package compiler

import (
  "context"
  "os"
  "path/filepath"
  "runtime"
  "strings"
  "sync"
  "sync/atomic"
  "testing"

  innerast "github.com/microsoft/TypeScript/tsc/internal/ast"
  innerbundled "github.com/microsoft/TypeScript/tsc/internal/bundled"
  innercompiler "github.com/microsoft/TypeScript/tsc/internal/compiler"
  innercore "github.com/microsoft/TypeScript/tsc/internal/core"
  innertsoptions "github.com/microsoft/TypeScript/tsc/internal/tsoptions"
  innertspath "github.com/microsoft/TypeScript/tsc/internal/tspath"
  innervfs "github.com/microsoft/TypeScript/tsc/internal/vfs"
  innercachedvfs "github.com/microsoft/TypeScript/tsc/internal/vfs/cachedvfs"
  innerosvfs "github.com/microsoft/TypeScript/tsc/internal/vfs/osvfs"
)

type countingMatchFS struct {
  innervfs.FS
  readCalls  atomic.Int64
  matchCalls atomic.Int64
}

func (f *countingMatchFS) ReadFile(path innertspath.RootedFilePath) (string, bool) {
  f.readCalls.Add(1)
  return f.FS.ReadFile(path)
}

func (f *countingMatchFS) MatchFileText(path innertspath.RootedFilePath, expected string, _ func() string) (bool, bool) {
  f.matchCalls.Add(1)
  if innerbundled.IsBundled(path.AsString()) {
    text, ok := f.FS.ReadFile(path)
    return ok && text == expected, true
  }
  return MatchOSFileText(path.AsString(), expected)
}

// TestMatchOSFileTextAndZeroAllocCacheHits verifies that MatchOSFileText proves
// unchanged files bit-for-bit without allocating throwaway file-size strings,
// handles UTF-8 BOM and multi-chunk files, detects single-byte edits, defers
// UTF-16 BOM to ReadFile, and keeps ShareParsedFiles at zero ReadFile calls on
// cache hits and one ReadFile call on cache misses.
//
// @evidence contracts/testing.md#behavioral-verification Exercises MatchOSFileText and ShareParsedFiles directly against real OS files and a counting VFS wrapper.
// @evidence contracts/testing.md#independent-expectations Exact byte equality, BOM stripping, single-byte mutation, ReadFile call counts and heap byte growth follow directly from the written fixtures.
// @evidence contracts/testing.md#distinguishing-cases Covers empty, UTF-8 BOM, multi-chunk (>64 KiB), same-length edit, different-length edit, UTF-16 fallback, cache hit (0 ReadFile) and cache miss (1 ReadFile).
// @evidence contracts/testing.md#execution-ownership In-package bridge/compiler unit test using t.TempDir without external processes.
func TestMatchOSFileTextAndZeroAllocCacheHits(t *testing.T) {
  root := t.TempDir()

  emptyPath := filepath.Join(root, "empty.d.ts")
  if err := os.WriteFile(emptyPath, nil, 0o644); err != nil {
    t.Fatal(err)
  }
  if matched, handled := MatchOSFileText(emptyPath, ""); !handled || !matched {
    t.Fatalf("empty file match = (%t, %t), want (true, true)", matched, handled)
  }

  // Multi-chunk (>64 KiB) .d.ts file with UTF-8 BOM.
  body := strings.Repeat("export declare const item_value: number;\n", 2500) // ~102 KiB
  largePath := filepath.Join(root, "large.d.ts")
  if err := os.WriteFile(largePath, append([]byte{0xEF, 0xBB, 0xBF}, []byte(body)...), 0o644); err != nil {
    t.Fatal(err)
  }
  if matched, handled := MatchOSFileText(largePath, body); !handled || !matched {
    t.Fatalf("UTF-8 BOM multi-chunk match = (%t, %t), want (true, true)", matched, handled)
  }

  // Verify no file-size string copy is allocated on MatchOSFileText hits.
  // Warm up sync.Pool after GC so the pooled scratch buffer is resident.
  runtime.GC()
  if matched, handled := MatchOSFileText(largePath, body); !handled || !matched {
    t.Fatalf("warmup match failed: (%t, %t)", matched, handled)
  }
  var before, after runtime.MemStats
  runtime.ReadMemStats(&before)
  const iterations = 64
  for range iterations {
    if matched, handled := MatchOSFileText(largePath, body); !handled || !matched {
      t.Fatalf("repeated match failed: (%t, %t)", matched, handled)
    }
  }
  runtime.ReadMemStats(&after)
  // 64 * ~102 KiB would allocate >6.4 MiB if ReadFile copied the file each time.
  // Even under -race (where sync.Pool randomly drops ~25% of 32 KiB scratch
  // buffers), pooled streaming verification allocates a small fraction of what
  // per-hit ReadFile strings would allocate.
  allocDelta := after.TotalAlloc - before.TotalAlloc
  maxExpected := uint64(iterations*len(body)) / 4
  if allocDelta >= maxExpected {
    t.Fatalf("MatchOSFileText allocated %d bytes across %d hits of %d-byte file (limit %d); expected zero file-string copies", allocDelta, iterations, len(body), maxExpected)
  }

  // Single-byte same-length edit must fail match cleanly (handled=true, matched=false).
  mutated := "X" + body[1:]
  if err := os.WriteFile(largePath, []byte(mutated), 0o644); err != nil {
    t.Fatal(err)
  }
  if matched, handled := MatchOSFileText(largePath, body); !handled || matched {
    t.Fatalf("same-length mutation match = (%t, %t), want (false, true)", matched, handled)
  }
  if matched, handled := MatchOSFileText(largePath, mutated); !handled || !matched {
    t.Fatalf("updated text match = (%t, %t), want (true, true)", matched, handled)
  }

  // Different-length edit must fail match cleanly after first chunk.
  if matched, handled := MatchOSFileText(largePath, mutated+"!"); !handled || matched {
    t.Fatalf("different-length mismatch = (%t, %t), want (false, true)", matched, handled)
  }

  // UTF-16 LE BOM must fall back (handled=false) so ReadFile decodes it.
  utf16Path := filepath.Join(root, "utf16.ts")
  if err := os.WriteFile(utf16Path, []byte{0xFF, 0xFE, 'a', 0}, 0o644); err != nil {
    t.Fatal(err)
  }
  if matched, handled := MatchOSFileText(utf16Path, "a"); handled || matched {
    t.Fatalf("UTF-16 BOM match = (%t, %t), want (false, false)", matched, handled)
  }

  // Verify ShareParsedFiles performs 0 ReadFile calls on cache hit and 1 on miss.
  cache := NewParsedFileCache()
  fs := &countingMatchFS{FS: innerbundled.WrapFS(innercachedvfs.From(innerosvfs.FS()))}
  host := ShareParsedFiles(cache, NewHost(innertspath.RootedDirectoryPath(root), fs, innerbundled.LibPath()))
  rootedLarge := innertspath.RootedFilePathFromAbsolute(filepath.ToSlash(largePath))
  opts := innerast.SourceFileParseOptions{
    FileName: rootedLarge,
    PathKey:  innertspath.PathKey(strings.ToLower(rootedLarge.AsString())),
  }

  first := host.GetSourceFile(opts)
  if first == nil || first.Text() != mutated {
    t.Fatalf("first GetSourceFile failed: %v", first)
  }
  if got := fs.readCalls.Load(); got != 1 {
    t.Fatalf("cold parse ReadFile calls = %d, want 1", got)
  }

  // Second host over the same cache must hit via MatchFileText with 0 ReadFile calls.
  fs2 := &countingMatchFS{FS: innerbundled.WrapFS(innercachedvfs.From(innerosvfs.FS()))}
  host2 := ShareParsedFiles(cache, NewHost(innertspath.RootedDirectoryPath(root), fs2, innerbundled.LibPath()))
  second := host2.GetSourceFile(opts)
  if second != first {
    t.Fatal("cache hit returned a different *ast.SourceFile pointer")
  }
  if got := fs2.readCalls.Load(); got != 0 {
    t.Fatalf("cache hit ReadFile calls = %d, want 0", got)
  }
  if got := fs2.matchCalls.Load(); got == 0 {
    t.Fatal("expected MatchFileText to be invoked on cache hit")
  }

  // Edit on disk: must invalidate cleanly and call ReadFile only ONCE (not twice).
  edited := body + "// updated\n"
  if err := os.WriteFile(largePath, []byte(edited), 0o644); err != nil {
    t.Fatal(err)
  }
  fs3 := &countingMatchFS{FS: innerbundled.WrapFS(innercachedvfs.From(innerosvfs.FS()))}
  host3 := ShareParsedFiles(cache, NewHost(innertspath.RootedDirectoryPath(root), fs3, innerbundled.LibPath()))
  third := host3.GetSourceFile(opts)
  if third == nil || third == first || third.Text() != edited {
    t.Fatalf("cache invalidation failed: same=%t", third == first)
  }
  if got := fs3.readCalls.Load(); got != 1 {
    t.Fatalf("cache miss ReadFile calls = %d, want 1 (no double read)", got)
  }

  // Concurrent store canonicalizes identical text to a single *ast.SourceFile pointer.
  const workers = 8
  results := make([]*innerast.SourceFile, workers)
  var wg sync.WaitGroup
  for i := range workers {
    wg.Add(1)
    go func(idx int) {
      defer wg.Done()
      fsW := &countingMatchFS{FS: innerbundled.WrapFS(innercachedvfs.From(innerosvfs.FS()))}
      hostW := ShareParsedFiles(cache, NewHost(innertspath.RootedDirectoryPath(root), fsW, innerbundled.LibPath()))
      results[idx] = hostW.GetSourceFile(opts)
    }(i)
  }
  wg.Wait()
  for i := 1; i < workers; i++ {
    if results[i] != results[0] {
      t.Fatalf("concurrent worker %d got distinct SourceFile pointer %p != %p", i, results[i], results[0])
    }
  }
}

// TestParsedFileCacheRetainsBundledLibsAcrossGC verifies that immutable
// embedded bundled library files (bundled:///libs/lib.*.d.ts) stay strongly
// shared in ParsedFileCache even after all Programs are dropped and GC runs.
//
// @evidence contracts/testing.md#behavioral-verification Parses an embedded bundled lib through ShareParsedFiles, drops caller references, forces GC and checks pointer identity on the next parse.
// @evidence contracts/testing.md#independent-expectations Bundled embedded libraries are immutable and must retain their SourceFile pointer across GC when innerbundled.Embedded is true.
// @evidence contracts/testing.md#distinguishing-cases Explicitly checks embedded bundled retention separately from weakly-held workspace files.
// @evidence contracts/testing.md#execution-ownership In-package bridge/compiler unit test using embedded bundled VFS.
func TestParsedFileCacheRetainsBundledLibsAcrossGC(t *testing.T) {
  if !innerbundled.Embedded {
    t.Skip("bundled libraries are not embedded in noembed builds")
  }
  root := t.TempDir()
  cache := NewParsedFileCache()
  fs := &countingMatchFS{FS: innerbundled.WrapFS(innercachedvfs.From(innerosvfs.FS()))}
  host := ShareParsedFiles(cache, NewHost(innertspath.RootedDirectoryPath(root), fs, innerbundled.LibPath()))
  libFile := innerbundled.LibPath().ResolveFile("lib.es5.d.ts")
  opts := innerast.SourceFileParseOptions{
    FileName: libFile,
    PathKey:  innertspath.PathKey(strings.ToLower(libFile.AsString())),
  }
  first := host.GetSourceFile(opts)
  if first == nil {
    t.Fatal("failed to load bundled lib.es5.d.ts")
  }
  firstAddr := first
  first = nil
  runtime.GC()
  runtime.GC()

  second := host.GetSourceFile(opts)
  if second != firstAddr {
    t.Fatalf("bundled lib.es5.d.ts was not retained across GC: got %p, want %p", second, firstAddr)
  }
}

// TestResetCheckerPoolRebuildsCheckerAndPreservesGlobalDiagnostics verifies
// that ResetCheckerPool drops the live checker instance and lazily creates a
// fresh checker on the next GetTypeChecker/diagnostics call while preserving
// semantic and global diagnostics.
//
// @evidence contracts/testing.md#behavioral-verification Builds a real upstream Program, collects initial checker pointer and diagnostics, resets the pool, and compares the reconstructed checker and diagnostics.
// @evidence contracts/testing.md#independent-expectations The authored type mismatch yields TS2322 both before and after ResetCheckerPool, while the new checker pointer differs from the released one.
// @evidence contracts/testing.md#distinguishing-cases Verifies both checker pointer replacement and identical semantic+global diagnostic counts after reset.
// @evidence contracts/testing.md#execution-ownership In-package bridge/compiler test over a temporary project directory.
func TestResetCheckerPoolRebuildsCheckerAndPreservesGlobalDiagnostics(t *testing.T) {
  root := t.TempDir()
  tsconfigPath := filepath.Join(root, "tsconfig.json")
  indexPath := filepath.Join(root, "index.ts")
  if err := os.WriteFile(tsconfigPath, []byte(`{"compilerOptions":{"strict":true,"noEmit":true,"target":"ES2022"},"files":["index.ts"]}`), 0o644); err != nil {
    t.Fatal(err)
  }
  if err := os.WriteFile(indexPath, []byte("export const count: number = 'oops';\n"), 0o644); err != nil {
    t.Fatal(err)
  }

  fs := innerbundled.WrapFS(innercachedvfs.From(innerosvfs.FS()))
  dir := innertspath.RootedDirectoryPathFromAbsolute(filepath.ToSlash(root))
  parsed, parseDiags := innertsoptions.GetParsedCommandLineOfConfigFile(
    innertspath.RootedFilePathFromAbsolute(filepath.ToSlash(tsconfigPath)),
    &innercore.CompilerOptions{},
    nil,
    innertsoptions.NewDefaultParseConfigHost(fs),
    nil,
  )
  if len(parseDiags) != 0 || parsed == nil {
    t.Fatalf("parse config failed: %v", parseDiags)
  }
  host := NewHost(dir, fs, innerbundled.LibPath())
  prog, err := innercompiler.NewProgram(context.Background(), NewProgramOptions(parsed, host, true))
  if err != nil || prog == nil {
    t.Fatalf("NewProgram failed: %v", err)
  }

  ctx := context.Background()
  c1, release1 := prog.GetTypeChecker(ctx)
  beforeDiags := prog.GetSemanticDiagnostics(ctx, nil)
  beforeGlobals := prog.GetGlobalDiagnostics(ctx)
  release1()
  if len(beforeDiags) == 0 {
    t.Fatal("expected TS2322 diagnostic before ResetCheckerPool")
  }

  ResetCheckerPool(prog)

  c2, release2 := prog.GetTypeChecker(ctx)
  defer release2()
  if c2 == nil {
    t.Fatal("expected non-nil Checker after ResetCheckerPool")
  }
  if c2 == c1 {
    t.Fatal("ResetCheckerPool did not replace the previous Checker instance")
  }
  afterDiags := prog.GetSemanticDiagnostics(ctx, nil)
  afterGlobals := prog.GetGlobalDiagnostics(ctx)
  if len(afterDiags) != len(beforeDiags) || len(afterGlobals) != len(beforeGlobals) {
    t.Fatalf("diagnostics changed after ResetCheckerPool: semantic %d vs %d, global %d vs %d", len(afterDiags), len(beforeDiags), len(afterGlobals), len(beforeGlobals))
  }
  if afterDiags[0].Code() != beforeDiags[0].Code() {
    t.Fatalf("diagnostic code mismatch: got TS%d, want TS%d", afterDiags[0].Code(), beforeDiags[0].Code())
  }
}
