package driver

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	shimast "github.com/microsoft/typescript-go/shim/ast"
	shimcompiler "github.com/microsoft/typescript-go/shim/compiler"
	shimprinter "github.com/microsoft/typescript-go/shim/printer"
	shimtspath "github.com/microsoft/typescript-go/shim/tspath"
)

type sessionTestPlugin struct {
	applyCalls int
	lastProg   *Program
	emitProg   *Program
	failText   string
}

func (p *sessionTestPlugin) ApplyProgram(prog *Program, ctx PluginContext) error {
	p.applyCalls++
	p.lastProg = ctx.Program
	for _, sf := range prog.TSProgram.SourceFiles() {
		if !sf.IsDeclarationFile && p.failText != "" && strings.Contains(sf.Text(), p.failText) {
			return errors.New("forbidden marker present")
		}
	}
	return nil
}

func (p *sessionTestPlugin) EmitTransform(ctx PluginContext) (PluginTransform, error) {
	p.emitProg = ctx.Program
	return func(ec *shimprinter.EmitContext, sf *shimast.SourceFile) *shimast.SourceFile {
		var visitor *shimast.NodeVisitor
		visitor = ec.NewNodeVisitor(func(node *shimast.Node) *shimast.Node {
			if node.Kind == shimast.KindStringLiteral && node.Text() == "before-emit" {
				return ec.Factory.NewStringLiteral("after-emit", shimast.TokenFlagsNone)
			}
			return visitor.VisitEachChild(node)
		})
		return visitor.VisitSourceFile(sf)
	}, nil
}

func TestSessionApplyResetsLinkedPluginsAndExposesProgramToEmitTransform(t *testing.T) {
	savedRegistry := append([]any(nil), pluginRegistry...)
	t.Cleanup(func() { pluginRegistry = savedRegistry })

	plugin := &sessionTestPlugin{failText: "FORBIDDEN"}
	pluginRegistry = []any{plugin}
	payload, _ := json.Marshal([]PluginEntry{{Name: "session-test", Stage: "transform", Config: map[string]any{}}})
	t.Setenv(LinkedPluginsEnv, string(payload))

	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	mainPath := filepath.Join(root, "main.ts")
	if err := os.WriteFile(filepath.Join(root, "tsconfig.json"), []byte(`{"compilerOptions":{"target":"ES2022","module":"ESNext","strict":true,"outDir":"out"},"files":["main.ts"]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(mainPath, []byte(`export const label = "FORBIDDEN";`), 0o644); err != nil {
		t.Fatal(err)
	}

	session, diags, err := NewSession(root, "tsconfig.json", LoadProgramOptions{})
	if err != nil || CountErrors(diags) != 0 {
		t.Fatalf("NewSession failed: err=%v diags=%v", err, diags)
	}
	defer session.Close()

	if err := session.Program().ApplyLinkedPlugins(); err == nil || !strings.Contains(err.Error(), "forbidden marker") {
		t.Fatalf("expected generation 1 ApplyProgram error, got %v", err)
	}
	if plugin.applyCalls != 1 || plugin.lastProg != session.Program() {
		t.Fatalf("unexpected generation 1 hook state: calls=%d progMatch=%t", plugin.applyCalls, plugin.lastProg == session.Program())
	}

	session.Apply(mainPath, `export const label = "before-emit";`)
	if plugin.applyCalls != 1 {
		t.Fatalf("Session.Apply must not invoke ApplyProgram eagerly: calls=%d", plugin.applyCalls)
	}
	if err := session.Program().ApplyLinkedPlugins(); err != nil {
		t.Fatalf("generation 2 ApplyProgram should succeed after fixing file: %v", err)
	}
	if plugin.applyCalls != 2 {
		t.Fatalf("expected ApplyProgram to re-run on generation 2, calls=%d", plugin.applyCalls)
	}

	transforms, err := session.Program().LinkedEmitTransforms()
	if err != nil || len(transforms) != 1 {
		t.Fatalf("LinkedEmitTransforms: len=%d err=%v", len(transforms), err)
	}
	if plugin.emitProg != session.Program() {
		t.Fatal("PluginContext.Program in EmitTransform did not match the active Program")
	}

	emitted := map[string]string{}
	if _, err := session.Program().EmitWithPluginTransformers(nil, func(name shimtspath.RootedFilePath, text string, _ *shimcompiler.WriteFileData) error {
		emitted[filepath.Base(string(name))] = text
		return nil
	}); err != nil {
		t.Fatalf("EmitWithPluginTransformers failed: %v", err)
	}
	if !strings.Contains(emitted["main.js"], `"after-emit"`) {
		t.Fatalf("emitted JS lacks EmitTransform rewrite:\n%s", emitted["main.js"])
	}
	sf := session.Program().TSProgram.GetSourceFile(shimtspath.ToRootedFilePath(mainPath, session.Program().TSProgram.GetCurrentDirectory()))
	if sf == nil || !strings.Contains(sf.Text(), `"before-emit"`) {
		t.Fatalf("source file missing or corrupted")
	}
	printed, _ := shimprinter.EmitSourceFileWithSourceMap(shimprinter.PrinterOptions{}, shimprinter.PrintHandlers{}, nil, sf)
	if !strings.Contains(printed, `"before-emit"`) || strings.Contains(printed, `"after-emit"`) {
		t.Fatalf("program SourceFile was mutated by emit transform:\n%s", printed)
	}
}

type loweringDiagnosticPlugin struct{}

func (loweringDiagnosticPlugin) LoweredDiagnostics(_ *Program, _ PluginContext, diagnostics []*shimast.Diagnostic) []*shimast.Diagnostic {
	var lowered []*shimast.Diagnostic
	for _, d := range diagnostics {
		if d.Code() == 1103 {
			lowered = append(lowered, d)
		}
	}
	return lowered
}

func (loweringDiagnosticPlugin) EmitTransform(_ PluginContext) (PluginTransform, error) {
	return func(ec *shimprinter.EmitContext, sf *shimast.SourceFile) *shimast.SourceFile {
		var visitor *shimast.NodeVisitor
		visitor = ec.NewNodeVisitor(func(node *shimast.Node) *shimast.Node {
			if node.Kind == shimast.KindForOfStatement && node.AsForInOrOfStatement().AwaitModifier != nil {
				return ec.Factory.NewEmptyStatement()
			}
			return visitor.VisitEachChild(node)
		})
		return visitor.VisitSourceFile(sf)
	}, nil
}

func TestEmitWithPluginTransformersHonorsDiagnosticPluginUnderNoEmitOnError(t *testing.T) {
	savedRegistry := append([]any(nil), pluginRegistry...)
	t.Cleanup(func() { pluginRegistry = savedRegistry })

	pluginRegistry = []any{loweringDiagnosticPlugin{}}
	payload, _ := json.Marshal([]PluginEntry{{Name: "lowering-diag", Stage: "transform", Config: map[string]any{}}})
	t.Setenv(LinkedPluginsEnv, string(payload))

	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "tsconfig.json"), []byte(`{"compilerOptions":{"target":"ES2022","module":"ESNext","strict":true,"noEmitOnError":true,"declaration":true,"outDir":"out"},"files":["main.ts"]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "main.ts"), []byte("export function* gen(xs: AsyncIterable<number>) {\n  for await (const x of xs) { yield x; }\n}\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	prog, diags, err := LoadProgram(root, "tsconfig.json", LoadProgramOptions{})
	if err != nil || CountErrors(diags) != 0 {
		t.Fatalf("LoadProgram failed: err=%v diags=%v", err, diags)
	}
	defer prog.Close()

	emitted := map[string]string{}
	emitDiags, err := prog.EmitWithPluginTransformers(nil, func(name shimtspath.RootedFilePath, text string, _ *shimcompiler.WriteFileData) error {
		emitted[filepath.Base(string(name))] = text
		return nil
	})
	if err != nil || CountErrors(emitDiags) != 0 {
		t.Fatalf("EmitWithPluginTransformers should succeed when DiagnosticPlugin withdraws TS1103: err=%v diags=%v", err, emitDiags)
	}
	if emitted["main.js"] == "" || emitted["main.d.ts"] == "" {
		t.Fatalf("expected both main.js and main.d.ts emitted, got keys=%v", emitted)
	}
	if strings.Contains(emitted["main.js"], "for await") {
		t.Fatalf("expected emit transform to lower for await:\n%s", emitted["main.js"])
	}
}

func TestLoadProgramOptionsLinkedPluginsJSONOverridesEnv(t *testing.T) {
	savedRegistry := append([]any(nil), pluginRegistry...)
	t.Cleanup(func() { pluginRegistry = savedRegistry })

	plugin := &sessionTestPlugin{}
	pluginRegistry = []any{plugin}
	payload, _ := json.Marshal([]PluginEntry{{Name: "session-test", Stage: "transform", Config: map[string]any{}}})

	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	mainPath := filepath.Join(root, "main.ts")
	if err := os.WriteFile(filepath.Join(root, "tsconfig.json"), []byte(`{"compilerOptions":{"target":"ES2022","module":"ESNext","strict":true,"outDir":"out"},"files":["main.ts"]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(mainPath, []byte(`export const label = "before-emit";`), 0o644); err != nil {
		t.Fatal(err)
	}

	// Empty LinkedPluginsJSON falls back to env (unset here -> 0 transforms).
	t.Setenv(LinkedPluginsEnv, "")
	progDefault, diags, err := LoadProgram(root, "tsconfig.json", LoadProgramOptions{})
	if err != nil || CountErrors(diags) != 0 {
		t.Fatalf("LoadProgram default failed: err=%v diags=%v", err, diags)
	}
	transformsDefault, err := progDefault.LinkedEmitTransforms()
	progDefault.Close()
	if err != nil || len(transformsDefault) != 0 {
		t.Fatalf("expected 0 transforms with empty env and empty option, got len=%d err=%v", len(transformsDefault), err)
	}

	// Non-empty LinkedPluginsJSON activates the plugin even when env is unset,
	// and survives Session.Apply generations.
	session, diags, err := NewSession(root, "tsconfig.json", LoadProgramOptions{LinkedPluginsJSON: string(payload)})
	if err != nil || CountErrors(diags) != 0 {
		t.Fatalf("NewSession with LinkedPluginsJSON failed: err=%v diags=%v", err, diags)
	}
	defer session.Close()

	transforms, err := session.Program().LinkedEmitTransforms()
	if err != nil || len(transforms) != 1 {
		t.Fatalf("expected 1 transform from LinkedPluginsJSON, got len=%d err=%v", len(transforms), err)
	}
	session.Apply(mainPath, `export const label = "before-emit"; // gen 2`)
	emitted := map[string]string{}
	if _, err := session.Program().EmitWithPluginTransformers(nil, func(name shimtspath.RootedFilePath, text string, _ *shimcompiler.WriteFileData) error {
		emitted[filepath.Base(string(name))] = text
		return nil
	}); err != nil {
		t.Fatalf("EmitWithPluginTransformers failed: %v", err)
	}
	if !strings.Contains(emitted["main.js"], `"after-emit"`) {
		t.Fatalf("emitted JS lacks transform from LinkedPluginsJSON:\n%s", emitted["main.js"])
	}

	// Explicit "[]" overrides a non-empty env variable.
	t.Setenv(LinkedPluginsEnv, string(payload))
	progOverrideEmpty, diags, err := LoadProgram(root, "tsconfig.json", LoadProgramOptions{LinkedPluginsJSON: "[]"})
	if err != nil || CountErrors(diags) != 0 {
		t.Fatalf("LoadProgram with LinkedPluginsJSON=[] failed: err=%v diags=%v", err, diags)
	}
	transformsEmpty, err := progOverrideEmpty.LinkedEmitTransforms()
	progOverrideEmpty.Close()
	if err != nil || len(transformsEmpty) != 0 {
		t.Fatalf("expected 0 transforms when LinkedPluginsJSON overrides env with [], got len=%d err=%v", len(transformsEmpty), err)
	}

	// Malformed LinkedPluginsJSON reports LoadProgramOptions.LinkedPluginsJSON in its error.
	if _, _, err := LoadProgram(root, "tsconfig.json", LoadProgramOptions{LinkedPluginsJSON: "{bad"}); err == nil || !strings.Contains(err.Error(), "LoadProgramOptions.LinkedPluginsJSON") {
		t.Fatalf("expected error naming LoadProgramOptions.LinkedPluginsJSON, got %v", err)
	}
}

type hostOutputEmitPlugin struct{}

func (hostOutputEmitPlugin) ApplyProgram(_ *Program, ctx PluginContext) error {
	outDir := filepath.Join(ctx.Cwd, "out")
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return err
	}
	sidePath := filepath.Join(outDir, "side-output.json")
	if err := os.WriteFile(sidePath, []byte(`{"ok":true}`), 0o644); err != nil {
		return err
	}
	ctx.ReportHostOutput(sidePath)
	return nil
}

func (hostOutputEmitPlugin) EmitTransform(_ PluginContext) (PluginTransform, error) {
	return func(_ *shimprinter.EmitContext, sf *shimast.SourceFile) *shimast.SourceFile {
		return sf
	}, nil
}

func TestEmitWithPluginTransformersWritesHostOutputsWithoutDeclarations(t *testing.T) {
	savedRegistry := append([]any(nil), pluginRegistry...)
	t.Cleanup(func() { pluginRegistry = savedRegistry })

	pluginRegistry = []any{hostOutputEmitPlugin{}}
	payload, _ := json.Marshal([]PluginEntry{{Name: "host-output-emit", Stage: "transform", Config: map[string]any{}}})

	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "tsconfig.json"), []byte(`{"compilerOptions":{"target":"ES2022","module":"ESNext","strict":true,"outDir":"out"},"files":["main.ts"]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "main.ts"), []byte("export const value = 1;\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	prog, diags, err := LoadProgram(root, "tsconfig.json", LoadProgramOptions{LinkedPluginsJSON: string(payload)})
	if err != nil || CountErrors(diags) != 0 {
		t.Fatalf("LoadProgram failed: err=%v diags=%v", err, diags)
	}
	defer prog.Close()

	emitted := map[string]string{}
	emitDiags, err := prog.EmitWithPluginTransformers(nil, func(name shimtspath.RootedFilePath, text string, _ *shimcompiler.WriteFileData) error {
		emitted[filepath.Base(string(name))] = text
		return nil
	})
	if err != nil || CountErrors(emitDiags) != 0 {
		t.Fatalf("EmitWithPluginTransformers failed: err=%v diags=%v", err, emitDiags)
	}
	if emitted["side-output.json"] != `{"ok":true}` {
		t.Fatalf("expected side-output.json via writeHostOutputs on JS-only emit, got %+v", emitted)
	}
}
