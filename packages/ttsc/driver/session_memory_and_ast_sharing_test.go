package driver

import (
  "encoding/json"
  "os"
  "path/filepath"
  "strings"
  "sync"
  "sync/atomic"
  "testing"

  shimast "github.com/microsoft/typescript-go/shim/ast"
)

type readOnlyProgramPlugin struct {
  mutates bool
  calls   atomic.Int64
}

func (p *readOnlyProgramPlugin) ApplyProgram(*Program, PluginContext) error {
  p.calls.Add(1)
  return nil
}

func (p *readOnlyProgramPlugin) MutatesASTs() bool {
  return p.mutates
}

type legacyMutatingProgramPlugin struct {
  calls atomic.Int64
}

func (p *legacyMutatingProgramPlugin) ApplyProgram(*Program, PluginContext) error {
  p.calls.Add(1)
  return nil
}

var (
  _ NonMutatingProgramPlugin = (*readOnlyProgramPlugin)(nil)
  _ ProgramPlugin            = (*legacyMutatingProgramPlugin)(nil)
)

// TestNonMutatingProgramPluginSharesASTsAcrossSessions verifies that a
// ProgramPlugin implementing NonMutatingProgramPlugin with MutatesASTs()==false
// shares *ast.SourceFile pointers across sessions while mutating plugins
// (both legacy ProgramPlugins and MutatesASTs()==true) isolate their ASTs.
//
// @evidence contracts/testing.md#behavioral-verification Opens real driver Sessions with registered linked plugins over a shared ParsedFileCache and compares *ast.SourceFile pointer identity.
// @evidence contracts/testing.md#independent-expectations Read-only opt-in shares identical pointers for unchanged .ts, .d.ts and lib.*.d.ts files while still invoking ApplyProgram; legacy and MutatesASTs()==true plugins parse distinct pointers.
// @evidence contracts/testing.md#distinguishing-cases Covers NonMutatingProgramPlugin(false), NonMutatingProgramPlugin(true), legacy ProgramPlugin, and a mixed pair of read-only + mutating plugins.
// @evidence contracts/testing.md#execution-ownership In-package driver unit test using t.TempDir, restoring pluginRegistry and closing all sessions on cleanup.
func TestNonMutatingProgramPluginSharesASTsAcrossSessions(t *testing.T) {
  savedRegistry := append([]any(nil), pluginRegistry...)
  t.Cleanup(func() { pluginRegistry = savedRegistry })

  root, err := filepath.EvalSymlinks(t.TempDir())
  if err != nil {
    t.Fatal(err)
  }
  write := residentFixtureWriter(t, root)
  cfg := `{"compilerOptions":{"strict":true,"target":"ES2022","module":"esnext","moduleResolution":"bundler","noEmit":true},"include":["src"]}`
  write("shared/types.d.ts", "export interface SharedConfig { readonly id: number; }\n")
  sharedTS := write("alpha/src/shared.ts", "import type { SharedConfig } from \"../../shared/types\";\nexport const cfg: SharedConfig = { id: 42 };\n")
  write("alpha/tsconfig.json", cfg)
  write("beta/tsconfig.json", cfg)
  write("beta/src/index.ts", "import { cfg } from \"../../alpha/src/shared\";\nexport const out: number = cfg.id;\n")
  sharedDTS := filepath.Join(root, "shared", "types.d.ts")

  findFile := func(prog *Program, target string) *shimast.SourceFile {
    t.Helper()
    want := filepath.ToSlash(target)
    for _, sf := range prog.TSProgram.SourceFiles() {
      if strings.EqualFold(string(sf.FileName()), want) {
        return sf
      }
    }
    t.Fatalf("program missing %s", target)
    return nil
  }
  findLib := func(prog *Program) *shimast.SourceFile {
    t.Helper()
    for _, sf := range prog.TSProgram.SourceFiles() {
      base := filepath.Base(string(sf.FileName()))
      if strings.HasPrefix(base, "lib.") && strings.HasSuffix(base, ".d.ts") {
        return sf
      }
    }
    t.Fatal("program has no default lib .d.ts")
    return nil
  }

  cache := NewParsedFileCache()

  // 1. Read-only NonMutatingProgramPlugin (MutatesASTs() == false) shares ASTs
  //    across sessions AND still executes ApplyProgram.
  roPlugin := &readOnlyProgramPlugin{mutates: false}
  pluginRegistry = []any{roPlugin}
  manifestSingle, _ := json.Marshal([]PluginEntry{{Name: "ro-plugin", Stage: "transform", Config: map[string]any{}}})

  alpha, diags, err := NewSession(filepath.Join(root, "alpha"), "tsconfig.json", LoadProgramOptions{
    ParsedFiles:       cache,
    LinkedPluginsJSON: string(manifestSingle),
  })
  if err != nil || CountErrors(diags) != 0 {
    t.Fatalf("alpha NewSession failed: err=%v diags=%v", err, diags)
  }
  defer alpha.Close()

  beta, diags, err := NewSession(filepath.Join(root, "beta"), "tsconfig.json", LoadProgramOptions{
    ParsedFiles:       cache,
    LinkedPluginsJSON: string(manifestSingle),
  })
  if err != nil || CountErrors(diags) != 0 {
    t.Fatalf("beta NewSession failed: err=%v diags=%v", err, diags)
  }
  defer beta.Close()

  if err := alpha.Program().ApplyLinkedPlugins(); err != nil {
    t.Fatalf("alpha ApplyLinkedPlugins failed: %v", err)
  }
  if err := beta.Program().ApplyLinkedPlugins(); err != nil {
    t.Fatalf("beta ApplyLinkedPlugins failed: %v", err)
  }
  if roPlugin.calls.Load() != 2 {
    t.Fatalf("read-only ApplyProgram calls = %d, want 2", roPlugin.calls.Load())
  }
  if alpha.Program().HasLinkedProgramPlugins() || alpha.Program().HasMutatingLinkedCheckPlugins() {
    t.Fatal("read-only NonMutatingProgramPlugin should not mark program as AST-mutating")
  }
  if !alpha.Program().CanLend() {
    t.Fatal("read-only NonMutatingProgramPlugin should keep program eligible to lend after ApplyLinkedPlugins")
  }

  alphaSharedTS := findFile(alpha.Program(), sharedTS)
  betaSharedTS := findFile(beta.Program(), sharedTS)
  if alphaSharedTS != betaSharedTS {
    t.Fatalf("read-only plugin failed to share .ts SourceFile pointer: %p != %p", alphaSharedTS, betaSharedTS)
  }
  alphaSharedDTS := findFile(alpha.Program(), sharedDTS)
  betaSharedDTS := findFile(beta.Program(), sharedDTS)
  if alphaSharedDTS != betaSharedDTS {
    t.Fatalf("read-only plugin failed to share .d.ts SourceFile pointer: %p != %p", alphaSharedDTS, betaSharedDTS)
  }
  if findLib(alpha.Program()) != findLib(beta.Program()) {
    t.Fatal("read-only plugin failed to share default lib .d.ts SourceFile pointer")
  }

  // 2. Legacy ProgramPlugin (does not implement NonMutatingProgramPlugin) stays conservative and isolates ASTs.
  legacyPlugin := &legacyMutatingProgramPlugin{}
  pluginRegistry = []any{legacyPlugin}
  legacySess, diags, err := NewSession(filepath.Join(root, "beta"), "tsconfig.json", LoadProgramOptions{
    ParsedFiles:       cache,
    LinkedPluginsJSON: string(manifestSingle),
  })
  if err != nil || CountErrors(diags) != 0 {
    t.Fatalf("legacy NewSession failed: err=%v diags=%v", err, diags)
  }
  defer legacySess.Close()
  if !legacySess.Program().HasLinkedProgramPlugins() {
    t.Fatal("legacy ProgramPlugin must be treated as AST-mutating")
  }
  if findFile(legacySess.Program(), sharedTS) == alphaSharedTS {
    t.Fatal("legacy mutating ProgramPlugin must not share *ast.SourceFile with clean sessions")
  }
  if findFile(legacySess.Program(), sharedDTS) == alphaSharedDTS {
    t.Fatal("legacy mutating ProgramPlugin must not share .d.ts *ast.SourceFile with clean sessions")
  }

  // 3. NonMutatingProgramPlugin returning MutatesASTs() == true also isolates ASTs.
  mutatingOptIn := &readOnlyProgramPlugin{mutates: true}
  pluginRegistry = []any{mutatingOptIn}
  mutatingSess, diags, err := NewSession(filepath.Join(root, "beta"), "tsconfig.json", LoadProgramOptions{
    ParsedFiles:       cache,
    LinkedPluginsJSON: string(manifestSingle),
  })
  if err != nil || CountErrors(diags) != 0 {
    t.Fatalf("mutating opt-in NewSession failed: err=%v diags=%v", err, diags)
  }
  defer mutatingSess.Close()
  if findFile(mutatingSess.Program(), sharedTS) == alphaSharedTS {
    t.Fatal("MutatesASTs()==true plugin must isolate ASTs")
  }

  // 4. Mixed read-only + mutating plugin list stays conservative and isolates ASTs.
  pluginRegistry = []any{roPlugin, legacyPlugin}
  manifestPair, _ := json.Marshal([]PluginEntry{
    {Name: "ro-plugin", Stage: "transform", Config: map[string]any{}},
    {Name: "mut-plugin", Stage: "transform", Config: map[string]any{}},
  })
  mixedSess, diags, err := NewSession(filepath.Join(root, "beta"), "tsconfig.json", LoadProgramOptions{
    ParsedFiles:       cache,
    LinkedPluginsJSON: string(manifestPair),
  })
  if err != nil || CountErrors(diags) != 0 {
    t.Fatalf("mixed NewSession failed: err=%v diags=%v", err, diags)
  }
  defer mixedSess.Close()
  if findFile(mixedSess.Program(), sharedTS) == alphaSharedTS {
    t.Fatal("mixed read-only + mutating plugin list must isolate ASTs")
  }
}

// TestSessionParsedFilesReusesUnchangedAndInvalidatesOnChange verifies that
// Session wires ParsedFiles across both initial NewSession opens (including
// default process-wide sharing when ParsedFiles is omitted) and Session.Apply
// program reconstructions, invalidates cleanly on content edits, and preserves
// complete inputObservationFS ReadFile proofs on cache hits.
//
// @evidence contracts/testing.md#behavioral-verification Opens multiple real Sessions, applies an import-changing edit, modifies disk text, and inspects SourceFile pointer identity and TransformGraph input proofs.
// @evidence contracts/testing.md#independent-expectations Unchanged .ts and .d.ts files share pointers across sessions and across reconstruction; edited files receive new pointers with new text; TransformGraph records zero unobserved-input failures.
// @evidence contracts/testing.md#distinguishing-cases Distinguishes unchanged reuse, disk-edit invalidation, reconstruction sharing of newly imported files, and input-observation integrity.
// @evidence contracts/testing.md#execution-ownership In-package driver unit test over temporary projects, closing every Session.
func TestSessionParsedFilesReusesUnchangedAndInvalidatesOnChange(t *testing.T) {
  root, err := filepath.EvalSymlinks(t.TempDir())
  if err != nil {
    t.Fatal(err)
  }
  write := residentFixtureWriter(t, root)
  cfg := `{"compilerOptions":{"strict":true,"target":"ES2022","module":"esnext","moduleResolution":"bundler","noEmit":true},"include":["src"]}`
  sharedDTS := write("shared/defs.d.ts", "export type Branded = string & { readonly __brand: unique symbol };\n")
  extraTS := write("shared/extra.ts", "export const extraVal: number = 7;\n")
  write("pkgA/tsconfig.json", cfg)
  aMain := write("pkgA/src/index.ts", "import type { Branded } from \"../../shared/defs\";\nexport const a: Branded = \"x\" as Branded;\n")
  write("pkgB/tsconfig.json", cfg)
  write("pkgB/src/index.ts", "import type { Branded } from \"../../shared/defs\";\nimport { extraVal } from \"../../shared/extra\";\nexport const b: number = extraVal;\nexport type B = Branded;\n")

  findFile := func(prog *Program, target string) *shimast.SourceFile {
    t.Helper()
    want := filepath.ToSlash(target)
    for _, sf := range prog.TSProgram.SourceFiles() {
      if strings.EqualFold(string(sf.FileName()), want) {
        return sf
      }
    }
    t.Fatalf("program missing %s", target)
    return nil
  }

  // Open pkgA and pkgB with default ParsedFiles (nil -> DefaultParsedFileCache).
  sessA, diags, err := NewSession(filepath.Join(root, "pkgA"), "tsconfig.json", LoadProgramOptions{})
  if err != nil || CountErrors(diags) != 0 {
    t.Fatalf("sessA NewSession: err=%v diags=%v", err, diags)
  }
  defer sessA.Close()

  sessB, diags, err := NewSession(filepath.Join(root, "pkgB"), "tsconfig.json", LoadProgramOptions{})
  if err != nil || CountErrors(diags) != 0 {
    t.Fatalf("sessB NewSession: err=%v diags=%v", err, diags)
  }
  defer sessB.Close()

  dtsA := findFile(sessA.Program(), sharedDTS)
  dtsB := findFile(sessB.Program(), sharedDTS)
  if dtsA != dtsB {
    t.Fatalf("sessions did not share unchanged .d.ts via default ParsedFiles: %p != %p", dtsA, dtsB)
  }

  // TransformGraph input observation proof on cache-hit session must remain complete.
  graphB := NewTransformGraph(sessB.Program(), filepath.Join(root, "pkgB"))
  if len(graphB.InputProofFailures) != 0 {
    t.Fatalf("cache-hit session had input proof failures: %v", graphB.InputProofFailures)
  }

  // Reconstruction via Session.Apply adding an import of shared/extra.ts must
  // pull sessB's already-parsed *ast.SourceFile from ParsedFiles!
  extraB := findFile(sessB.Program(), extraTS)
  reused := sessA.Apply(aMain, "import type { Branded } from \"../../shared/defs\";\nimport { extraVal } from \"../../shared/extra\";\nexport const a: number = extraVal;\nexport type A = Branded;\n")
  if reused {
    t.Fatal("adding an import should reconstruct the program")
  }
  extraA := findFile(sessA.Program(), extraTS)
  if extraA != extraB {
    t.Fatalf("Session.Apply reconstruction did not reuse newly imported file from ParsedFiles: %p != %p", extraA, extraB)
  }
  if findFile(sessA.Program(), sharedDTS) != dtsA {
    t.Fatal("Session.Apply reconstruction failed to retain unchanged .d.ts pointer")
  }

  // Modify shared/defs.d.ts on disk -> new session must invalidate cleanly while
  // still sharing unchanged shared/extra.ts.
  updatedDTS := "export type Branded = number & { readonly __brand: unique symbol };\n"
  if err := os.WriteFile(sharedDTS, []byte(updatedDTS), 0o644); err != nil {
    t.Fatal(err)
  }
  sessC, diags, err := NewSession(filepath.Join(root, "pkgB"), "tsconfig.json", LoadProgramOptions{})
  if err != nil || CountErrors(diags) != 0 {
    t.Fatalf("sessC NewSession after edit: err=%v diags=%v", err, diags)
  }
  defer sessC.Close()

  dtsC := findFile(sessC.Program(), sharedDTS)
  if dtsC == dtsA || dtsC.Text() != updatedDTS {
    t.Fatalf("modified .d.ts was not invalidated cleanly: same=%t text=%q", dtsC == dtsA, dtsC.Text())
  }
  if findFile(sessC.Program(), extraTS) != extraB {
    t.Fatal("unchanged .ts was not shared after unrelated .d.ts changed")
  }
}

// TestSessionReleaseCheckerAndEnsureCheckerRecovery verifies that
// Session.ReleaseChecker drops live Checker references while retaining parsed
// files and config, that EnsureChecker / Checker / Program lazily reconstruct
// a fresh checker returning identical types and diagnostics, and that
// concurrent access is race-free.
//
// @evidence contracts/testing.md#behavioral-verification Exercises ReleaseChecker, HasChecker, EnsureChecker, Checker, Program, Diagnostics and Apply on a real Session, including concurrent goroutine stress.
// @evidence contracts/testing.md#independent-expectations Diagnostics (TS2322) and checker type strings must match identically before and after release, while the reconstructed Checker is a fresh instance.
// @evidence contracts/testing.md#distinguishing-cases Verifies idempotent release, non-waking Contains/HasChecker, recovery via EnsureChecker, recovery via Program() directly, post-recovery Apply, and concurrent safety.
// @evidence contracts/testing.md#execution-ownership In-package driver unit test over a temporary project, closing the Session on cleanup.
func TestSessionReleaseCheckerAndEnsureCheckerRecovery(t *testing.T) {
  root, err := filepath.EvalSymlinks(t.TempDir())
  if err != nil {
    t.Fatal(err)
  }
  write := residentFixtureWriter(t, root)
  write("tsconfig.json", `{"compilerOptions":{"strict":true,"target":"ES2022","noEmit":true},"files":["index.ts"]}`)
  indexPath := write("index.ts", "export const ok: number = 123;\nexport const bad: number = \"wrong\";\n")

  session, diags, err := NewSession(root, "tsconfig.json", LoadProgramOptions{ForceNoEmit: true})
  if err != nil || len(diags) != 0 || session == nil {
    t.Fatalf("NewSession failed: err=%v diags=%v", err, diags)
  }
  defer session.Close()

  if !session.HasChecker() {
    t.Fatal("newly opened Session must have a live checker")
  }
  initialChecker := session.Checker()
  if initialChecker == nil {
    t.Fatal("initial Checker() returned nil")
  }
  initialDiags := session.Program().Diagnostics()
  if !containsCode(initialDiags, 2322) {
    t.Fatalf("expected TS2322 before ReleaseChecker, got %v", initialDiags)
  }
  initialSF := session.Program().SourceFile(indexPath)
  initialType := initialChecker.TypeToString(initialChecker.GetTypeAtLocation(initialSF.Statements.Nodes[0]))

  // Release checker (twice for idempotency) and verify non-waking inspection.
  session.ReleaseChecker()
  session.ReleaseChecker()
  if session.HasChecker() {
    t.Fatal("HasChecker() must be false after ReleaseChecker()")
  }
  if !session.Contains(indexPath) {
    t.Fatal("Contains() must still report retained files after ReleaseChecker()")
  }
  if session.HasChecker() {
    t.Fatal("Contains() must not wake the released checker")
  }

  // Explicit recovery via EnsureChecker returns a fresh checker with identical results.
  rebuiltChecker := session.EnsureChecker()
  if rebuiltChecker == nil {
    t.Fatal("EnsureChecker() returned nil after ReleaseChecker()")
  }
  if rebuiltChecker == initialChecker {
    t.Fatal("EnsureChecker() returned the old checker pointer instead of reconstructing")
  }
  if !session.HasChecker() {
    t.Fatal("HasChecker() must be true after EnsureChecker()")
  }
  rebuiltSF := session.Program().SourceFile(indexPath)
  if rebuiltSF != initialSF {
    t.Fatal("ReleaseChecker/EnsureChecker must retain the parsed *ast.SourceFile without reparsing")
  }
  rebuiltType := rebuiltChecker.TypeToString(rebuiltChecker.GetTypeAtLocation(rebuiltSF.Statements.Nodes[0]))
  if rebuiltType != initialType {
    t.Fatalf("type changed after checker recovery: got %q, want %q", rebuiltType, initialType)
  }
  afterDiags := session.Program().Diagnostics()
  if len(afterDiags) != len(initialDiags) || !containsCode(afterDiags, 2322) {
    t.Fatalf("diagnostics changed after recovery: got %v, want %v", afterDiags, initialDiags)
  }

  // Release again and verify transparent recovery via session.Program() directly.
  session.ReleaseChecker()
  if session.HasChecker() {
    t.Fatal("HasChecker() must be false after second ReleaseChecker()")
  }
  prog := session.Program()
  if prog == nil || prog.Checker == nil || !session.HasChecker() {
    t.Fatal("session.Program() must transparently ensure a live Checker")
  }
  if prog.Checker == rebuiltChecker {
    t.Fatal("second ReleaseChecker() did not drop the previous checker")
  }

  // Post-recovery incremental Apply must continue working cleanly.
  if !session.Apply(indexPath, "export const ok: number = 123;\nexport const bad: number = 456;\n") {
    t.Fatal("expected body edit after recovery to reuse program")
  }
  if fixedDiags := session.Program().Diagnostics(); len(fixedDiags) != 0 {
    t.Fatalf("expected 0 diagnostics after fixing error, got %v", fixedDiags)
  }

  // Concurrent ReleaseChecker / EnsureChecker / HasChecker / Contains stress.
  var wg sync.WaitGroup
  for i := range 8 {
    wg.Add(1)
    go func(id int) {
      defer wg.Done()
      for j := range 20 {
        switch (id + j) % 4 {
        case 0:
          session.ReleaseChecker()
        case 1:
          if c := session.EnsureChecker(); c == nil {
            t.Errorf("concurrent EnsureChecker returned nil")
          }
        case 2:
          _ = session.HasChecker()
        case 3:
          if !session.Contains(indexPath) {
            t.Errorf("concurrent Contains returned false")
          }
        }
      }
    }(i)
  }
  wg.Wait()

  // Final check after concurrent stress returns identical clean result.
  if finalDiags := session.Program().Diagnostics(); len(finalDiags) != 0 {
    t.Fatalf("expected 0 diagnostics after concurrent stress, got %v", finalDiags)
  }
}
