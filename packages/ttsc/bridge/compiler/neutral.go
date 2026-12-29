package compiler

import (
  "context"
  "crypto/sha256"
  "encoding/hex"
  "errors"
  "io"
  "os"
  "path/filepath"
  "slices"
  "sort"
  "sync"
  "sync/atomic"
  "unsafe"
  "weak"

  innerast "github.com/microsoft/TypeScript/tsc/internal/ast"
  innerbundled "github.com/microsoft/TypeScript/tsc/internal/bundled"
  innercompiler "github.com/microsoft/TypeScript/tsc/internal/compiler"
  "github.com/microsoft/TypeScript/tsc/internal/contentmapper"
  innercore "github.com/microsoft/TypeScript/tsc/internal/core"
  innerlocale "github.com/microsoft/TypeScript/tsc/internal/locale"
  innermodule "github.com/microsoft/TypeScript/tsc/internal/module"
  innernativepath "github.com/microsoft/TypeScript/tsc/internal/nativepath"
  inneroutputpaths "github.com/microsoft/TypeScript/tsc/internal/outputpaths"
  innerparser "github.com/microsoft/TypeScript/tsc/internal/parser"
  innertsoptions "github.com/microsoft/TypeScript/tsc/internal/tsoptions"
  innertspath "github.com/microsoft/TypeScript/tsc/internal/tspath"
  innervfs "github.com/microsoft/TypeScript/tsc/internal/vfs"
  innerosvfs "github.com/microsoft/TypeScript/tsc/internal/vfs/osvfs"
)

// Version-neutral compiler operations.
//
// The TypeScript 7.0 and 7.1 compilers construct hosts, update Programs and
// report path identity through different signatures. Code that must compile on
// both compiler targets calls these functions, which the 7.0 shim declares
// with identical signatures. Here each makes the 7.1 call.

// NewHost returns a compiler host over fs that finds the bundled library files
// at defaultLibraryPath. TypeScript 7.0 hosts carry currentDirectory as the
// Program's working directory; TypeScript 7.1 takes it from the parsed config,
// so here it is unused.
//
// @evidence contracts/common.md#principled-implementation Calls NewCompilerHost with the filesystem and library path and no config cache, trace or content-mapper project; 7.1 hosts carry no working directory.
// @evidence contracts/common.md#clear-and-simple-design One constructor call keeps the target difference inside the shim.
// @evidence contracts/common.md#prohibited-implementation-shortcuts No host behavior is reimplemented here.
// @evidence contracts/common.md#meaningful-documentation Native prose states each target's use of currentDirectory.
// @evidence contracts/portability.md#os-neutral-implementation The supplied FS owns every native operation the host later makes; construction performs none.
// @evidenceExclude contracts/performance.md#efficient-algorithms Construction assigns fields and chooses no algorithm.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work Each call returns a fresh host; callers share one by holding it.
// @evidence contracts/performance.md#bound-retention-and-release-resources The host retains fs and the library path for the caller's lifetime and owns no handle.
func NewHost(currentDirectory innertspath.RootedDirectoryPath, fs innervfs.FS, defaultLibraryPath innertspath.RootedDirectoryPath) innercompiler.CompilerHost {
  return innercompiler.NewCompilerHost(fs, defaultLibraryPath, nil, nil, nil)
}

// ProjectHosts builds the compiler hosts of the Programs one parsed project
// produces and owns what those hosts share. On TypeScript 7.1 that is the
// project's content mappers: when the config declares `contentMappers` and the
// command line passed `--runExternalCode`, every host transforms content-mapped
// files through one mapper project, and Close stops the mapper processes. A nil
// ProjectHosts builds plain hosts. TypeScript 7.0 has no content mappers.
//
// @evidence contracts/common.md#principled-implementation Mirrors tsc's own setup: a content-mapper host and its ProjectSpec project exist only under runExternalCode with configured mappers, and the project is handed to every compiler host.
// @evidence contracts/common.md#clear-and-simple-design One value pairs host construction with the release of the mapper state the hosts share, so incremental hosts keep the project the first host used.
// @evidence contracts/common.md#prohibited-implementation-shortcuts The compiler's own runExternalCode gate and mapper resolution decide whether mappers run; no ttsc authorization or mapping policy is added.
// @evidence contracts/common.md#meaningful-documentation Native prose states when mappers run, the nil meaning and the 7.0 difference.
// @evidence contracts/portability.md#os-neutral-implementation Mapper processes start through spawnContentMapper's os/exec boundary in each mapper package's directory; the supplied FS owns every file read.
// @evidenceExclude contracts/performance.md#efficient-algorithms This declaration chooses no algorithm; its fields retain shared mapper state and resolved manifest names.
// @evidence contracts/performance.md#reuse-equivalent-work Every host built from one ProjectHosts shares one mapper project, so an incremental generation reuses the processes the first generation started.
// @evidence contracts/performance.md#bound-retention-and-release-resources The mapper project and host, and with them every spawned mapper process, live until Close; Close releases them once.
type ProjectHosts struct {
  mappers   contentmapper.Host
  project   contentmapper.Project
  closeOnce sync.Once
  closeErr  error
  manifests []string
}

// NewProjectHosts returns the hosts of Programs built from config. It starts
// no process: mapper processes start when a host first reads a mapped file.
//
// @evidence contracts/common.md#principled-implementation Opens the content-mapper host and project exactly as tsc's NewContentMapperHost and getContentMapperProject do, from the config's resolved mappers and effective options.
// @evidence contracts/common.md#clear-and-simple-design One gate returns either a nil value or a value holding the mapper project.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Mapper resolution and its diagnostics stay with the config parser; this function adds none.
// @evidence contracts/common.md#meaningful-documentation Native prose states that construction starts no process.
// @evidence contracts/portability.md#os-neutral-implementation Native filepath.Join constructs manifest paths in resolved package directories; mapper processes start later through spawnContentMapper.
// @evidence contracts/performance.md#efficient-algorithms Construction checks the gate and copies each configured mapper package directory into a manifest path. Cost and returned path storage follow mapper count and path text.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work Each call opens its own mapper state; callers share it by holding the value.
// @evidence contracts/performance.md#bound-retention-and-release-resources The returned value owns the mapper host and project until Close.
func NewProjectHosts(config *innertsoptions.ParsedCommandLine) *ProjectHosts {
  if config == nil || !config.CompilerOptions().RunExternalCode.IsTrue() || len(config.ContentMappers()) == 0 {
    return nil
  }
  diagnosticLocale, _ := innerlocale.Parse(config.CompilerOptions().Locale)
  mappers := contentmapper.NewHost(context.Background(), contentmapper.SpawnerFunc(spawnContentMapper), diagnosticLocale)
  manifests := make([]string, 0, len(config.ContentMappers()))
  for _, mapper := range config.ContentMappers() {
    if mapper.PackageDirectory != "" {
      manifests = append(manifests, filepath.Join(string(mapper.PackageDirectory), "package.json"))
    }
  }
  return &ProjectHosts{
    manifests: manifests,
    mappers:   mappers,
    project: mappers.Project(contentmapper.ProjectSpec{
      ConfigFileName:  config.ConfigName(),
      Mappers:         config.ContentMappers(),
      CompilerOptions: config.CompilerOptions(),
    }),
  }
}

// Dependencies returns mapper manifests and upstream-declared dynamic inputs.
// WatchedFiles can open dynamic project configuration; its error is returned
// alongside manifests so callers keep recovery inputs without claiming success.
//
// @evidence contracts/common.md#principled-implementation Uses the pinned upstream Project.WatchedFiles declaration and resolved mapper package directories; it does not infer reads from mapper code.
// @evidence contracts/common.md#clear-and-simple-design One projection transfers the project-owned dependency population without changing the mapper protocol.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Upstream errors remain errors and manifests remain available for recovery; no post-compile hash is invented.
// @evidence contracts/common.md#meaningful-documentation Native prose documents lazy opening, declaration scope and partial error results.
// @evidence contracts/portability.md#os-neutral-implementation Native filepath.Join anchors manifests in resolved package directories; upstream watched paths retain their absolute native spelling.
// @evidence contracts/performance.md#efficient-algorithms Copies declared input names and sorts them; upstream WatchedFiles can open dynamic mapper projects and perform protocol IO.
// @evidence contracts/performance.md#reuse-equivalent-work Upstream project state shares opened configuration; each returned slice is independently owned.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned names escape to the caller; ProjectHosts still owns mapper lifetime through Close.
func (h *ProjectHosts) Dependencies() ([]string, error) {
  if h == nil {
    return nil, nil
  }
  inputs := append([]string(nil), h.manifests...)
  watched, err := h.project.WatchedFiles()
  for _, file := range watched {
    inputs = append(inputs, string(file))
  }
  sort.Strings(inputs)
  return inputs, err
}

// Host returns a compiler host over fs, like NewHost, that transforms
// content-mapped files through this project's mappers.
//
// @evidence contracts/common.md#principled-implementation Calls NewCompilerHost with the shared mapper project, the argument tsc passes for the same project.
// @evidence contracts/common.md#clear-and-simple-design A nil receiver reduces to NewHost, so callers need no separate plain-host branch.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Content-mapped file loading stays the compiler host's.
// @evidence contracts/common.md#meaningful-documentation Native prose states the relation to NewHost.
// @evidence contracts/portability.md#os-neutral-implementation The supplied FS owns every native read the host makes.
// @evidenceExclude contracts/performance.md#efficient-algorithms Construction assigns fields.
// @evidence contracts/performance.md#reuse-equivalent-work Every returned host shares one mapper project.
// @evidence contracts/performance.md#bound-retention-and-release-resources The host borrows the project; Close on the ProjectHosts releases it.
func (h *ProjectHosts) Host(currentDirectory innertspath.RootedDirectoryPath, fs innervfs.FS, defaultLibraryPath innertspath.RootedDirectoryPath) innercompiler.CompilerHost {
  if h == nil {
    return NewHost(currentDirectory, fs, defaultLibraryPath)
  }
  return innercompiler.NewCompilerHost(fs, defaultLibraryPath, nil, nil, h.project)
}

// Close closes the mapper project and stops every mapper process. Later calls
// return the first result.
//
// @evidence contracts/common.md#principled-implementation Closes the project before its host, the order tsc releases them in.
// @evidence contracts/common.md#clear-and-simple-design sync.Once makes release idempotent for every owner that closes it.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Both close errors are returned rather than dropped.
// @evidence contracts/common.md#meaningful-documentation Native prose states repeated-call behavior.
// @evidence contracts/portability.md#os-neutral-implementation Stopping a mapper closes its pipes and kills its process through os/exec.
// @evidenceExclude contracts/performance.md#efficient-algorithms Release closes two handles.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work Release coordinates no shared computation.
// @evidence contracts/performance.md#bound-retention-and-release-resources After Close no mapper process of this project remains; hosts built from it can no longer transform mapped files.
func (h *ProjectHosts) Close() error {
  if h == nil {
    return nil
  }
  h.closeOnce.Do(func() {
    h.closeErr = errors.Join(h.project.Close(), h.mappers.Close())
  })
  return h.closeErr
}

// UpdateProgram returns a Program in which only the file keyed by changed was
// edited, the changed file as host parsed it, and whether the old Program's
// data was reused. A nil Program means the update could not be made.
//
// @evidence contracts/common.md#principled-implementation Calls Program.UpdateProgram with the Program's own checker pool and module resolver.
// @evidence contracts/common.md#clear-and-simple-design One method call keeps the target difference inside the shim.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Reuse decisions remain the compiler's.
// @evidence contracts/common.md#meaningful-documentation Native prose states the three results and the nil meaning.
// @evidenceExclude contracts/portability.md#os-neutral-implementation The host owns any filesystem read; this call adds none.
// @evidence contracts/performance.md#efficient-algorithms The compiler reparses only the changed file and reuses the rest when it can.
// @evidence contracts/performance.md#reuse-equivalent-work The compiler decides reuse of the old Program's files and data.
// @evidence contracts/performance.md#bound-retention-and-release-resources The new Program may share data with the old one; the caller owns releasing the old Program's checkers.
func UpdateProgram(program *innercompiler.Program, changed innertspath.PathKey, host innercompiler.CompilerHost) (*innercompiler.Program, *innerast.SourceFile, bool) {
  // A background context is never cancelled, so the compiler reports no error.
  next, file, reused, err := program.UpdateProgram(context.Background(), changed, host, nil, nil)
  if err != nil {
    return nil, file, false
  }
  return next, file, reused
}

// LendParsedFiles wraps host so a Program built over it takes each file that
// program already parsed, instead of parsing it again, when the file still
// reads the same text under the same parse options. This is how tsc's watch
// builds its next Program from the files it parsed: a Program whose imports
// moved, or a reload after files were added or removed, parses only what
// changed. Files that program lacked, or that now read differently, are parsed
// by host. Release ends the lending, after which the wrapper is host itself;
// the built Program may keep the wrapper but never keeps program reachable
// through it. program must not have had its ASTs changed in place, since only
// its text is compared.
//
// @evidence contracts/common.md#principled-implementation A lent file is the one the compiler parsed from the same text under the same parse options, as tsc's watch reuses a parsed file whose content did not change; a changed or new file goes to the host unchanged.
// @evidence contracts/common.md#clear-and-simple-design One host wrapper keeps reuse beside the compiler's own GetSourceFile, and the release bounds it to one construction.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Every lent file is proven by its current text, not by an event, a time or the caller's report.
// @evidence contracts/common.md#meaningful-documentation Native prose states what is lent, what is parsed, the release and the in-place mutation precondition.
// @evidence contracts/portability.md#os-neutral-implementation The text is read through host's own filesystem, the read the compiler's host makes, and paths are the compiler's own keys.
// @evidence contracts/performance.md#efficient-algorithms Each requested file costs one indexed lookup and one read of its text; only a file whose text or options changed is parsed.
// @evidence contracts/performance.md#reuse-equivalent-work Every unchanged file parsed once serves each later generation, so incremental diagnostics keep the same files too.
// @evidence contracts/performance.md#bound-retention-and-release-resources Release drops program, so no generation keeps its predecessor reachable through its host; the files lent are shared with program.
func LendParsedFiles(program *innercompiler.Program, host innercompiler.CompilerHost) (innercompiler.CompilerHost, func()) {
  lending := &lendingHost{CompilerHost: host}
  lending.program.Store(program)
  return lending, func() { lending.program.Store(nil) }
}

// lendingHost answers GetSourceFile from the Program it lends while lending.
type lendingHost struct {
  innercompiler.CompilerHost
  program atomic.Pointer[innercompiler.Program]
}

// FileTextMatcher is an optional interface a vfs.FS may implement to prove
// whether ReadFile(path) currently equals expected without allocating a
// throwaway Go string copy on parse-cache hits. expectedSHA256 computes the
// lowercase hex SHA-256 of expected when an input-observing wrapper needs the
// content digest, and is invoked only when the text matches.
//
// Return values:
//   - (true, true):   file exists, matches expected, and any read observation
//                     has been recorded identically to ReadFile.
//   - (false, true):  file does not match expected (no string was allocated).
//   - (false, false): matcher cannot verify without ReadFile; caller falls
//                     back to ReadFile.
//
// @evidence contracts/common.md#principled-implementation Every cache hit is still proven against the file's current bytes rather than a timestamp or path guess, while eliminating throwaway heap string copies.
// @evidence contracts/common.md#clear-and-simple-design One optional VFS capability lets every filesystem wrapper participate without breaking plain vfs.FS implementations.
// @evidence contracts/common.md#prohibited-implementation-shortcuts A file that cannot be verified without decoding falls back to ReadFile instead of assuming a match.
// @evidence contracts/common.md#meaningful-documentation Native prose defines the three return states and observation contract.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Interface declaration performs no native operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms Interface declaration chooses no algorithm.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work Interface declaration coordinates no work.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Interface declaration retains no state.
type FileTextMatcher interface {
  MatchFileText(path innertspath.RootedFilePath, expected string, expectedSHA256 func() string) (matched bool, handled bool)
}

var fileMatchBufPool = sync.Pool{
  New: func() any {
    buf := make([]byte, 32*1024)
    return &buf
  },
}

func bytesEqualString(b []byte, s string) bool {
  if len(b) != len(s) {
    return false
  }
  if len(b) == 0 {
    return true
  }
  return unsafe.String(&b[0], len(b)) == s
}

func sha256HexString(text string) string {
  digest := sha256.Sum256(unsafe.Slice(unsafe.StringData(text), len(text)))
  return hex.EncodeToString(digest[:])
}

// MatchOSFileText compares the regular OS file at path against expected using
// a pooled read buffer, avoiding a throwaway Go string allocation on hits.
// UTF-8 BOM stripping matches osvfs.ReadFile; UTF-16 BOMs and non-regular
// files return (false, false) so the caller falls back to ReadFile.
//
// @evidence contracts/common.md#principled-implementation Streaming byte comparison with UTF-8 BOM handling matches osvfs.ReadFile semantics bit-for-bit without allocating a new string copy.
// @evidence contracts/common.md#clear-and-simple-design One pooled-buffer loop handles size precheck, BOM stripping and chunk comparison, deferring UTF-16 and errors to ReadFile.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Every byte of a matching file is compared against expected; mtime or size alone never authorizes a hit.
// @evidence contracts/common.md#meaningful-documentation Native prose states BOM handling and fallback conditions.
// @evidence contracts/portability.md#os-neutral-implementation filepath.FromSlash converts normalized compiler paths and nativepath.IsNetworkPath mirrors osvfs network-path rejection.
// @evidence contracts/performance.md#efficient-algorithms Size mismatch exits after the first chunk; matching files stream in 32 KiB chunks using zero-allocation byte-to-string comparison.
// @evidence contracts/performance.md#reuse-equivalent-work Scratch buffers are reused across concurrent callers via sync.Pool.
// @evidence contracts/performance.md#bound-retention-and-release-resources File descriptors close on every return path and only fixed-size pooled scratch buffers are retained.
func MatchOSFileText(path string, expected string) (matched bool, handled bool) {
  if innernativepath.IsNetworkPath(path) {
    return false, false
  }
  f, err := os.Open(filepath.FromSlash(path))
  if err != nil {
    return false, false
  }
  defer f.Close()
  info, err := f.Stat()
  if err != nil || !info.Mode().IsRegular() {
    return false, false
  }
  fileSize := info.Size()
  if len(expected) == 0 && fileSize == 0 {
    return true, true
  }
  bufPtr := fileMatchBufPool.Get().(*[]byte)
  buf := *bufPtr
  defer fileMatchBufPool.Put(bufPtr)

  n, readErr := io.ReadFull(f, buf)
  if readErr != nil && readErr != io.EOF && readErr != io.ErrUnexpectedEOF {
    return false, false
  }
  if n >= 2 && ((buf[0] == 0xFF && buf[1] == 0xFE) || (buf[0] == 0xFE && buf[1] == 0xFF)) {
    return false, false
  }
  chunk := buf[:n]
  expectedDiskSize := int64(len(expected))
  if n >= 3 && buf[0] == 0xEF && buf[1] == 0xBB && buf[2] == 0xBF {
    chunk = buf[3:n]
    expectedDiskSize += 3
  }
  if fileSize != expectedDiskSize {
    return false, true
  }
  if len(chunk) > len(expected) || !bytesEqualString(chunk, expected[:len(chunk)]) {
    return false, true
  }
  offset := len(chunk)
  for readErr == nil {
    n, readErr = io.ReadFull(f, buf)
    if readErr != nil && readErr != io.EOF && readErr != io.ErrUnexpectedEOF {
      return false, false
    }
    if n > 0 {
      if offset+n > len(expected) || !bytesEqualString(buf[:n], expected[offset:offset+n]) {
        return false, true
      }
      offset += n
    }
  }
  return offset == len(expected), true
}

// MatchFileText checks whether fs.ReadFile(path) currently equals expected
// without allocating a throwaway string copy when fs implements
// FileTextMatcher or is the base OS VFS.
//
// @evidence contracts/common.md#principled-implementation Delegates to FileTextMatcher wrappers or direct OS streaming comparison and declines unhandled filesystems cleanly.
// @evidence contracts/common.md#clear-and-simple-design One dispatch helper keeps wrapper forwarding and base-OS matching in one place.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Unrecognized filesystems return (false, false) so callers fall back to ReadFile rather than guessing.
// @evidence contracts/common.md#meaningful-documentation Native prose states the supported fast paths and fallback contract.
// @evidence contracts/portability.md#os-neutral-implementation Delegates OS path handling to MatchOSFileText or the supplied VFS wrapper.
// @evidence contracts/performance.md#efficient-algorithms One interface check avoids allocating file-text strings on cache hits.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The dispatcher owns no cache of its own.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Retains nothing across calls.
func MatchFileText(fs innervfs.FS, path innertspath.RootedFilePath, expected string, expectedSHA256 func() string) (matched bool, handled bool) {
  if fs == nil {
    return false, false
  }
  if matcher, ok := fs.(FileTextMatcher); ok {
    return matcher.MatchFileText(path, expected, expectedSHA256)
  }
  if fs == innerosvfs.FS() {
    return MatchOSFileText(path.AsString(), expected)
  }
  return false, false
}

func (h *lendingHost) GetSourceFile(opts innerast.SourceFileParseOptions) *innerast.SourceFile {
  if program := h.program.Load(); program != nil {
    if file := program.GetSourceFileByPath(opts.PathKey); file != nil && file.ContentMapper() == "" && file.ParseOptions() == opts {
      expected := file.Text()
      if matched, handled := MatchFileText(h.FS(), opts.FileName, expected, func() string { return sha256HexString(expected) }); handled {
        if matched {
          return file
        }
      } else if text, ok := h.FS().ReadFile(opts.FileName); ok && text == expected {
        return file
      }
    }
  }
  return h.CompilerHost.GetSourceFile(opts)
}

// ParsedFileCache holds the files the Programs of one process parsed, so a
// Program built over ShareParsedFiles takes a file another Program already
// parsed and bound instead of parsing it again. The TypeScript-Go language
// server shares files among the Programs of its projects the same way: a
// parsed file depends only on its text and parse options, and binding reads
// nothing else. The cache stores each live version separately and refers to
// workspace and dependency files weakly, while keeping immutable embedded
// bundled library files (bundled:///libs/lib.*.d.ts) strongly referenced so
// standard libraries are not repeatedly collected and re-parsed across
// sessions. A non-bundled file stays shared while some Program keeps it and is
// dropped once none does. A file a content mapper produced belongs to its
// project's mapper and is never shared. The zero value is not ready; use
// NewParsedFileCache.
//
// @evidence contracts/common.md#principled-implementation A file is keyed by the parse options the compiler parsed it under, and binding takes only the file, so two Programs that request the same options and read the same text get the same tree the compiler would have built for either. Mapped files are excluded because their text comes from a per-project mapper process, not from the shared read.
// @evidence contracts/common.md#clear-and-simple-design One cache value per process is the only state; ShareParsedFiles wraps each host over it.
// @evidence contracts/common.md#prohibited-implementation-shortcuts No file is shared on a path match alone; every hit is proven by its current text.
// @evidence contracts/common.md#meaningful-documentation Native prose states what is shared, why it is equivalent, the mapped-file exclusion, weak versus bundled retention and the constructor requirement.
// @evidenceExclude contracts/portability.md#os-neutral-implementation The type performs no filesystem, path or process operation.
// @evidence contracts/performance.md#efficient-algorithms Lookup takes one lock and inspects live versions of one parse key. Insertion canonicalizes concurrent parses of identical text and prunes prior versions of that key. A sweep runs when the map doubles past its last live count.
// @evidence contracts/performance.md#reuse-equivalent-work Every file parsed under the same options and text is parsed and bound once while any Program keeps it, and immutable bundled libraries stay shared across session lifecycles.
// @evidence contracts/performance.md#bound-retention-and-release-resources Non-bundled entries hold weak pointers so the cache never keeps workspace or dependency files alive past their owning Programs; only the fixed, bounded set of embedded bundled library files is held strongly, and a sweep removes dead keys.
type ParsedFileCache struct {
  mu    sync.Mutex
  files map[innerast.SourceFileParseOptions]parsedFileVersions
  live  int
}

// NewParsedFileCache returns an empty cache for the Programs of one process.
//
// @evidence contracts/common.md#principled-implementation An empty map holds no file, so the first Program parses everything it reads.
// @evidence contracts/common.md#clear-and-simple-design One constructor initializes the only field that needs it.
// @evidence contracts/common.md#prohibited-implementation-shortcuts No file is preloaded.
// @evidence contracts/common.md#meaningful-documentation Native prose states the scope of one cache.
// @evidenceExclude contracts/portability.md#os-neutral-implementation The constructor performs no native operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms The constructor allocates one map.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The constructor coordinates no shared work.
// @evidence contracts/performance.md#bound-retention-and-release-resources The caller owns the cache; it holds no workspace file strongly.
func NewParsedFileCache() *ParsedFileCache {
  return &ParsedFileCache{files: make(map[innerast.SourceFileParseOptions]parsedFileVersions)}
}

// ShareParsedFiles wraps host so a Program built or updated over it takes each
// file cache holds that still reads the same text under the same parse
// options, and adds every unmapped file host parses to cache. Several
// Programs, of the same project or of different projects, then share one tree
// per file. No Program may change a parsed tree in place, since only its text
// is compared.
//
// @evidence contracts/common.md#principled-implementation A shared file is the one the compiler parsed from the same text under the same parse options, as the language server's parse cache shares it among projects; a changed, new or mapped file goes to host unchanged.
// @evidence contracts/common.md#clear-and-simple-design One host wrapper keeps reuse beside the compiler's own GetSourceFile, as LendParsedFiles does for one Program.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Every shared file is proven by its current text, not by an event, a time or the caller's report.
// @evidence contracts/common.md#meaningful-documentation Native prose states what is taken, what is added and the in-place mutation precondition.
// @evidence contracts/portability.md#os-neutral-implementation The text is verified through host's own filesystem, the read the compiler's host makes, and the key is the compiler's own parse options.
// @evidence contracts/performance.md#efficient-algorithms A cached file costs one lookup and one zero-allocation text verification when the filesystem supports FileTextMatcher; misses read and parse at most once.
// @evidence contracts/performance.md#reuse-equivalent-work Each file parsed once serves every Program built over the cache while one of them keeps it, and immutable bundled libraries stay shared across sessions.
// @evidence contracts/performance.md#bound-retention-and-release-resources The wrapper keeps host and cache; non-bundled files belong to the Programs that took them.
func ShareParsedFiles(cache *ParsedFileCache, host innercompiler.CompilerHost) innercompiler.CompilerHost {
  return &sharingHost{CompilerHost: host, cache: cache}
}

// sharingHost answers GetSourceFile from its cache before its host.
type sharingHost struct {
  innercompiler.CompilerHost
  cache *ParsedFileCache
}

func (h *sharingHost) GetSourceFile(opts innerast.SourceFileParseOptions) *innerast.SourceFile {
  versions := h.cache.lookup(opts)
  latest := versions.latest.sourceFile()
  if latest != nil || len(versions.older) != 0 {
    fs := h.FS()
    if latest != nil {
      expected := latest.Text()
      if matched, handled := MatchFileText(fs, opts.FileName, expected, func() string { return versions.latest.sha256(expected) }); handled {
        if matched {
          return latest
        }
        for _, entry := range versions.older {
          if file := entry.sourceFile(); file != nil {
            olderText := file.Text()
            if olderMatched, olderHandled := MatchFileText(fs, opts.FileName, olderText, func() string { return entry.sha256(olderText) }); olderHandled && olderMatched {
              return file
            }
          }
        }
        // Fast matcher proved none of the cached versions match without
        // allocating a string copy; fall through to a single host read+parse.
        goto miss
      }
    }
    // Fallback for filesystems that do not support zero-allocation matching:
    // read once, compare against all live versions, and parse the already-read
    // text on miss so the file is never read twice.
    text, ok := fs.ReadFile(opts.FileName)
    if !ok {
      return nil
    }
    if latest != nil && text == latest.Text() {
      return latest
    }
    for _, entry := range versions.older {
      if file := entry.sourceFile(); file != nil && text == file.Text() {
        return file
      }
    }
    file := innerparser.ParseSourceFile(opts, text, innercore.EnsureScriptKindFromFileName(opts.FileName))
    if file != nil && file.ContentMapper() == "" && file.ParseOptions() == opts {
      return h.cache.store(opts, file)
    }
    return file
  }
miss:
  file := h.CompilerHost.GetSourceFile(opts)
  if file != nil && file.ContentMapper() == "" && file.ParseOptions() == opts {
    return h.cache.store(opts, file)
  }
  return file
}

// cachedSourceFile pairs a SourceFile reference with a lazily memoized SHA-256
// digest of its text. Only immutable embedded bundled libraries hold a strong
// pointer; all other files use weak pointers so GC reclaims them once no
// Program references them.
type cachedSourceFile struct {
  file       weak.Pointer[innerast.SourceFile]
  strong     *innerast.SourceFile
  sha256Once sync.Once
  sha256Hex  string
}

func newCachedSourceFile(opts innerast.SourceFileParseOptions, file *innerast.SourceFile) *cachedSourceFile {
  entry := &cachedSourceFile{file: weak.Make(file)}
  if innerbundled.IsBundled(opts.FileName.AsString()) {
    entry.strong = file
  }
  return entry
}

func (e *cachedSourceFile) sourceFile() *innerast.SourceFile {
  if e == nil {
    return nil
  }
  if e.strong != nil {
    return e.strong
  }
  return e.file.Value()
}

func (e *cachedSourceFile) sha256(text string) string {
  e.sha256Once.Do(func() {
    e.sha256Hex = sha256HexString(text)
  })
  return e.sha256Hex
}

// Keep the usual single live version inline. Older slices stay immutable so
// readers can verify text after dropping the cache lock.
type parsedFileVersions struct {
  latest *cachedSourceFile
  older  []*cachedSourceFile
}

func (c *ParsedFileCache) lookup(opts innerast.SourceFileParseOptions) parsedFileVersions {
  c.mu.Lock()
  defer c.mu.Unlock()
  return c.files[opts]
}

func (c *ParsedFileCache) store(opts innerast.SourceFileParseOptions, file *innerast.SourceFile) *innerast.SourceFile {
  c.mu.Lock()
  defer c.mu.Unlock()
  previous := c.files[opts]
  if prevFile := previous.latest.sourceFile(); prevFile != nil {
    if prevFile == file || prevFile.Text() == file.Text() {
      return prevFile
    }
  }
  for _, entry := range previous.older {
    if prevFile := entry.sourceFile(); prevFile != nil {
      if prevFile == file || prevFile.Text() == file.Text() {
        return prevFile
      }
    }
  }
  next := parsedFileVersions{latest: newCachedSourceFile(opts, file)}
  if previous.latest.sourceFile() != nil {
    next.older = append(next.older, previous.latest)
  }
  for _, entry := range previous.older {
    if entry.sourceFile() != nil {
      next.older = append(next.older, entry)
    }
  }
  c.files[opts] = next
  if len(c.files) < 2*max(c.live, 1024) {
    return file
  }
  for key, versions := range c.files {
    if versions.latest.sourceFile() == nil && !slices.ContainsFunc(versions.older, func(entry *cachedSourceFile) bool { return entry.sourceFile() != nil }) {
      delete(c.files, key)
    }
  }
  c.live = len(c.files)
  return file
}

// ProgramCaseSensitivity reports the case policy the Program compares file
// names with.
//
// @evidence contracts/common.md#principled-implementation Returns Program.CaseSensitivity.
// @evidence contracts/common.md#clear-and-simple-design One method call keeps the target difference inside the shim.
// @evidence contracts/common.md#prohibited-implementation-shortcuts The policy is the Program's own, not probed again.
// @evidence contracts/common.md#meaningful-documentation Native prose names what the policy governs.
// @evidenceExclude contracts/portability.md#os-neutral-implementation The Program answers from its stored policy without a native call.
// @evidenceExclude contracts/performance.md#efficient-algorithms A stored value is returned.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The function coordinates no shared work.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The function retains nothing.
func ProgramCaseSensitivity(program *innercompiler.Program) innertspath.CaseSensitivity {
  return program.CaseSensitivity()
}

// ProgramPathKey returns the key the Program files fileName under, which is
// the canonical form of its absolute path.
//
// @evidence contracts/common.md#principled-implementation Returns Program.PathKeyForFileName, the key the Program indexes its files by.
// @evidence contracts/common.md#clear-and-simple-design One method call keeps the target difference inside the shim.
// @evidence contracts/common.md#prohibited-implementation-shortcuts No path canonicalization is reimplemented here.
// @evidence contracts/common.md#meaningful-documentation Native prose states the canonical-key meaning.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Key derivation manipulates path text only.
// @evidenceExclude contracts/performance.md#efficient-algorithms The compiler owns the canonicalization.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The function coordinates no shared work.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The function retains nothing beyond the returned key.
func ProgramPathKey(program *innercompiler.Program, fileName innertspath.RootedFilePath) innertspath.PathKey {
  return program.PathKeyForFileName(fileName)
}

// SourceFilesToEmit returns the program files a whole-program emit writes.
//
// @evidence contracts/common.md#principled-implementation Calls 7.1's GetSourceFilesToEmit with no target files and no forced declaration or JavaScript emit, the emitter's whole-program file set.
// @evidence contracts/common.md#clear-and-simple-design One call per target keeps compiler signature differences out of every emit caller.
// @evidence contracts/common.md#prohibited-implementation-shortcuts File selection remains the compiler's.
// @evidence contracts/common.md#meaningful-documentation Native prose states the whole-program scope.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Selection reads Program state and performs no native operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms The compiler owns the file scan.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The function coordinates no shared work.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned slice is caller-owned.
func SourceFilesToEmit(host innercompiler.SourceFileMayBeEmittedHost) []*innerast.SourceFile {
  return GetSourceFilesToEmit(host, nil, false, false)
}

// OutputPathsFor returns the emitter's output paths for one source file
// without forcing declaration paths.
//
// @evidence contracts/common.md#principled-implementation Calls 7.1's GetOutputPathsFor with an empty ForceEmitPaths, the paths the emitter writes.
// @evidence contracts/common.md#clear-and-simple-design One call per target keeps compiler signature differences out of every emit caller.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Path derivation remains the compiler's.
// @evidence contracts/common.md#meaningful-documentation Native prose states the unforced mode.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Path derivation manipulates path text only.
// @evidenceExclude contracts/performance.md#efficient-algorithms The compiler owns the derivation.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The function coordinates no shared work.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned paths are caller-owned.
func OutputPathsFor(source *innerast.SourceFile, options *innercore.CompilerOptions, host inneroutputpaths.OutputPathsHost) *inneroutputpaths.OutputPaths {
  return GetOutputPathsFor(source, options, host, ForceEmitPaths{})
}

// TargetedEmitOptions returns EmitOptions that emit target alone through
// writeFile, or the whole program when target is nil.
//
// @evidence contracts/common.md#principled-implementation Sets 7.1's TargetSourceFiles list to the single target, or leaves it nil for a whole-program emit.
// @evidence contracts/common.md#clear-and-simple-design One constructor per target keeps EmitOptions field differences out of every emit caller.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Emit scope remains the compiler's interpretation of the field.
// @evidence contracts/common.md#meaningful-documentation Native prose states the nil meaning.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Construction performs no native operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms Construction assigns two fields.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The function coordinates no shared work.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned value is caller-owned.
func TargetedEmitOptions(target *innerast.SourceFile, writeFile innercompiler.WriteFile) innercompiler.EmitOptions {
  var targets []*innerast.SourceFile
  if target != nil {
    targets = []*innerast.SourceFile{target}
  }
  return innercompiler.EmitOptions{TargetSourceFiles: targets, WriteFile: writeFile}
}

// EmitsWholeProgram reports whether options name no target file.
//
// @evidence contracts/common.md#principled-implementation Reads 7.1's TargetSourceFiles list.
// @evidence contracts/common.md#clear-and-simple-design One predicate per target keeps EmitOptions field differences out of every emit caller.
// @evidence contracts/common.md#prohibited-implementation-shortcuts The predicate reads the field the compiler reads.
// @evidence contracts/common.md#meaningful-documentation Native prose states the predicate.
// @evidenceExclude contracts/portability.md#os-neutral-implementation The predicate performs no native operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms The predicate reads one field.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The function coordinates no shared work.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The function retains nothing.
func EmitsWholeProgram(options innercompiler.EmitOptions) bool {
  return options.TargetSourceFiles == nil
}

// NewProgramOptions returns the options of a Program over config built through
// host. useSourceOfProjectReference reads a referenced project's sources rather
// than its declaration outputs. Every other option keeps the compiler default.
//
// @evidence contracts/common.md#principled-implementation Fills 7.1's ProgramConfig and ProgramHosts groups.
// @evidence contracts/common.md#clear-and-simple-design One constructor per target keeps ProgramOptions' layout difference out of every Program caller.
// @evidence contracts/common.md#prohibited-implementation-shortcuts The returned options leave every other field at the compiler's default.
// @evidence contracts/common.md#meaningful-documentation Native prose names the three fields set and the defaults.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Construction performs no native operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms Construction assigns three fields.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The function coordinates no shared work.
// @evidence contracts/performance.md#bound-retention-and-release-resources The returned options reference the caller's config and host without copying them.
func NewProgramOptions(config *innertsoptions.ParsedCommandLine, host innercompiler.CompilerHost, useSourceOfProjectReference bool) innercompiler.ProgramOptions {
  return innercompiler.ProgramOptions{
    ProgramConfig: innercompiler.ProgramConfig{Config: config, UseSourceOfProjectReference: useSourceOfProjectReference},
    ProgramHosts:  innercompiler.ProgramHosts{Host: host},
  }
}

// ResolveModuleName resolves moduleName as an import written in containingFile
// under mode would resolve, whether or not containingFile imports it. The
// Program's cached resolutions hold only the specifiers its files wrote, so a
// plugin that needs the target of one no file wrote (a package its transform
// introduces, a specifier the checker printed) resolves it here. The result is
// never nil; an unresolved name answers false from IsResolved. TypeScript 7.1
// keeps no resolver on the Program and exports none, so this makes the one the
// Program's own lookups make (newResolver, over its resolution data and its
// project-reference view of the host).
//
// @evidence contracts/common.md#principled-implementation Links Program.newResolver to construct the Program's own DefaultResolver over its resolution data and project-reference host view, then calls ResolveModuleName with no redirectedReference, matching 7.0's Program.ResolveModuleName.
// @evidence contracts/common.md#clear-and-simple-design One wrapper and one private linkname keep the 7.1 unexported resolver constructor inside the bridge while matching 7.0's signature.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Uses unmodified upstream newResolver via linkname rather than reimplementing resolution or bypassing project-reference mapping; shim_audit checks the linked signature against upstream.
// @evidence contracts/common.md#meaningful-documentation Native prose explains why cached Program resolutions are insufficient, the non-nil result and IsResolved convention, and why 7.1 invokes newResolver.
// @evidence contracts/portability.md#os-neutral-implementation The Program's host, case sensitivity and filesystem own every path lookup and symlink check; this call adds no native operation.
// @evidence contracts/performance.md#efficient-algorithms Each call constructs one lightweight resolver wrapper via newResolver and delegates candidate and package probing to the compiler's resolver without extra traversal.
// @evidence contracts/performance.md#reuse-equivalent-work The constructed resolver shares the Program's resolutionData (package.json and directory caches) and projectReferenceFileMapper rather than rebuilding resolution state from disk.
// @evidence contracts/performance.md#bound-retention-and-release-resources The transient resolver wrapper is discarded after the call and the returned ResolvedModule is caller-owned; no handle or retained state is added.
func ResolveModuleName(program *innercompiler.Program, moduleName string, containingFile innertspath.RootedFilePath, mode innercore.ResolutionMode) *innermodule.ResolvedModule {
  resolved, _, _ := programNewResolver(program).ResolveModuleName(moduleName, containingFile, mode, nil)
  return resolved
}

// programNewResolver is the Program's unexported resolver constructor.
//
//go:linkname programNewResolver github.com/microsoft/TypeScript/tsc/internal/compiler.(*Program).newResolver
func programNewResolver(program *innercompiler.Program) *innermodule.DefaultResolver

// ResetCheckerPool replaces program's checker pool with a fresh, uninitialized
// lazy built-in checker pool so the Go garbage collector can reclaim every
// live TypeChecker and its semantic caches while retaining the Program's
// parsed files, module resolutions, and compiler options. Subsequent checker
// or diagnostic calls lazily construct a fresh checker with identical behavior
// (including global diagnostics). Callers must not access any previously
// acquired checker from program concurrently with or after ResetCheckerPool.
//
// @evidence contracts/common.md#principled-implementation Links unmodified upstream Program.initCheckerPool with nil factories to reinstall the lazy built-in checkerPool, preserving compilerCheckerPool and global diagnostics.
// @evidence contracts/common.md#clear-and-simple-design One bridge function and one private linkname keep checker-pool reclamation inside the compiler bridge.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Uses unmodified upstream initCheckerPool rather than patching checker internals or replacing the pool with an external pool that drops global diagnostics; shim_audit validates the linkname signature.
// @evidence contracts/common.md#meaningful-documentation Native prose states what is reclaimed, what is preserved, lazy reconstruction and the concurrency precondition.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Performs in-memory pointer replacement with no native filesystem or process operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms Replaces two pool pointers with a tiny uninitialized lazy pool struct.
// @evidence contracts/performance.md#reuse-equivalent-work Parsed ASTs, bindings and module resolutions remain intact for subsequent checks after checker reclamation.
// @evidence contracts/performance.md#bound-retention-and-release-resources Releases the Program's references to live Checker instances so idle Sessions can return hundreds of megabytes of semantic cache heap to the runtime.
func ResetCheckerPool(program *innercompiler.Program) {
  if program == nil {
    return
  }
  programInitCheckerPool(program, nil, nil)
}

// programInitCheckerPool is the Program's unexported checker-pool initializer.
//
//go:linkname programInitCheckerPool github.com/microsoft/TypeScript/tsc/internal/compiler.(*Program).initCheckerPool
func programInitCheckerPool(program *innercompiler.Program, create func(*innercompiler.Program) innercompiler.CheckerPool, assign func([]*innerast.SourceFile) []int)

// SourceFileForResolvedModule returns the Program's source file for resolved,
// following a package redirect, or nil when the Program holds none. resolved
// is a resolution IsResolved answers true for. TypeScript 7.1 looks the file up
// by its resolved path key.
//
// @evidence contracts/common.md#principled-implementation Calls 7.1's Program.GetSourceFileForResolvedModule with resolved, which looks up by ResolvedPath and falls back to the Program's parse-file redirect for ResolvedFileName.
// @evidence contracts/common.md#clear-and-simple-design One method call keeps the 7.0 filename versus 7.1 ResolvedModule parameter difference inside the bridge.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Source-file lookup and redirect resolution stay the compiler's.
// @evidence contracts/common.md#meaningful-documentation Native prose states the redirect lookup, the nil result when unloaded, the IsResolved precondition and the 7.1 lookup key.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Lookup queries the Program's in-memory file and redirect maps without performing native filesystem operations.
// @evidenceExclude contracts/performance.md#efficient-algorithms Lookup delegates to the Program's map-indexed file and redirect lookup and chooses no separate algorithm.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work The function coordinates no shared work beyond reading the Program's loaded file table.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned SourceFile remains owned by the Program; the function retains nothing.
func SourceFileForResolvedModule(program *innercompiler.Program, resolved *innermodule.ResolvedModule) *innerast.SourceFile {
  return program.GetSourceFileForResolvedModule(resolved)
}

// BatchEnv is the environment variable that marks a process spawned to run one
// batch command and exit (`TTSC_BATCH=1`). BeginBatchOnce activates the
// compiler's batch-compilation hook only when this variable equals "1".
const BatchEnv = "TTSC_BATCH"

var (
  batchMu           sync.Mutex
  batchStarted      bool
  batchProgramBound func()
  batchHook         = beginBatchForProgram
)

// BeginBatch starts the compiler source's batch-compilation runtime policy
// when built with the ttsc_compiler_batch tag, delegating to the compiler
// module's internal/batch.Begin, and returns two no-op functions otherwise.
// Call programBound once each Program is parsed and bound and before it is
// checked, and call end to restore runtime settings when the process outlives
// the batch.
//
// @evidence contracts/common.md#principled-implementation Delegates to internal/batch.Begin under ttsc_compiler_batch (which this shim module may import because its module path is rooted under the compiler module) and returns non-nil no-op callbacks when untagged so callers use one unconditional signature.
// @evidence contracts/common.md#clear-and-simple-design One version-neutral exported entry forwards to build-constrained unexported helpers in batch.go and batch_noop.go, keeping the optional internal import isolated behind ttsc_compiler_batch.
// @evidence contracts/common.md#prohibited-implementation-shortcuts No GC policy is invented or duplicated in ttsc; untagged builds perform no runtime tuning of their own.
// @evidence contracts/common.md#meaningful-documentation Native prose states the build-tag behavior, the no-op fallback and the lifecycle of both returned callbacks.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Performs no native filesystem, path or process operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms One direct call with no local traversal or data structure; runtime tuning belongs to the compiler's internal/batch package when present.
// @evidenceExclude contracts/performance.md#reuse-equivalent-work Callers own per-process batch coordination; this wrapper forwards each call.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Returned callbacks transfer to the caller and this wrapper retains no state or handle.
func BeginBatch() (programBound func(), end func()) {
  return beginBatch()
}

// BeginBatchOnce starts the compiler's batch-compilation policy at most once
// per process for a one-shot host when TTSC_BATCH=1 (BatchEnv) is set in the
// process environment. Call it before creating a Program, bind the created
// Program with BindSourceFiles, and call the returned programBound function
// before checking or diagnostics.
//
// The hook's end callback is not called because the process ends with its
// batch. Inactive hooks return a callable no-op. Hosts that want to bind only
// for an active hook use BeginBatchOnceForProgram. Resident hosts do not start
// either entry point.
//
// @evidence contracts/common.md#principled-implementation Returns the active callback from BeginBatchOnceForProgram or the public callable no-op.
// @evidence contracts/common.md#clear-and-simple-design The companion operation owns activation and synchronization for both calling contracts.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Performs no runtime tuning of its own; delegates solely to the linked compiler's batch hook when TTSC_BATCH=1 and leaves untagged or unmarked processes untouched.
// @evidence contracts/common.md#meaningful-documentation Native paragraphs state who calls BeginBatchOnce, the pre-create and post-bind/pre-check ordering, why end is not called, the no-op return without the marker and that resident hosts must not call it.
// @evidenceExclude contracts/portability.md#os-neutral-implementation Reads one process environment variable via os.Getenv and invokes in-process Go callbacks with no filesystem, path or subprocess operation.
// @evidenceExclude contracts/performance.md#efficient-algorithms One environment lookup and a mutex-guarded boolean check with constant work.
// @evidence contracts/performance.md#reuse-equivalent-work Process-wide batchStarted ensures the compiler's batch hook runs at most once across all one-shot hosts in the same process, reusing its programBound callback for subsequent batch loads.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Stores one process-lifetime callback reference when activated; the marker states the process ends with its batch, so end is never invoked and no handle is acquired.
func BeginBatchOnce() (programBound func()) {
  if bound := BeginBatchOnceForProgram(); bound != nil {
    return bound
  }
  return noopBatchBound
}

// BeginBatchOnceForProgram returns a post-bind callback only when a compiler
// hook needs it. Call it before Program creation and bind the Program before
// invoking a non-nil callback.
//
// @evidence contracts/common.md#principled-implementation An exact batch marker gates one synchronized call to the build-selected hook, whose nullable callback authorizes explicit binding.
// @evidence contracts/common.md#clear-and-simple-design Both batch entry points share this activation and one process-wide callback.
// @evidence contracts/common.md#prohibited-implementation-shortcuts Inactive and untagged compilers leave the normal binder schedule intact.
// @evidence contracts/common.md#meaningful-documentation The comment states when the nullable callback is acquired and used.
// @evidenceExclude contracts/portability.md#os-neutral-implementation The gate reads one shared process environment name and invokes an in-process callback.
// @evidenceExclude contracts/performance.md#efficient-algorithms One environment lookup and at most one constant-time mutex-protected check per call.
// @evidence contracts/performance.md#reuse-equivalent-work The callback returned by the one attempted batch hook is shared by later loads.
// @evidenceExclude contracts/performance.md#bound-retention-and-release-resources One nullable callback is kept for the life of the one-shot process and no handle is acquired.
func BeginBatchOnceForProgram() func() {
  if os.Getenv(BatchEnv) != "1" {
    return nil
  }
  batchMu.Lock()
  if !batchStarted {
    batchProgramBound, _ = batchHook()
    batchStarted = true
  }
  bound := batchProgramBound
  batchMu.Unlock()
  return bound
}

func noopBatchBound() {}
