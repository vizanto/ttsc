package driver

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	shimcompiler "github.com/microsoft/typescript-go/shim/compiler"
)

// A plugin resolves specifiers no file of the Program wrote: a package its
// transform introduces, a module the checker printed. The neutral pair answers
// them on both compiler targets, where the Program's cached resolutions cannot.
func TestNeutralResolveModuleNameResolvesSpecifiersNoFileImports(t *testing.T) {
	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	files := map[string]string{
		"tsconfig.json":                  `{"compilerOptions":{"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","types":[],"strict":true,"noEmit":true,"paths":{"@scope/mapped":["./loaded.ts"]}},"files":["index.ts","loaded.ts"]}`,
		"package.json":                   `{"type":"module"}`,
		"index.ts":                       `export const index = 1;`,
		"loaded.ts":                      `export const loaded = 2;`,
		"unloaded.ts":                    `export const unloaded = 3;`,
		"node_modules/pkg/package.json":  `{"name":"pkg","version":"1.0.0","type":"module","exports":{".":{"types":"./index.d.ts","default":"./index.js"}}}`,
		"node_modules/pkg/index.d.ts":    `export declare const pkg: number;`,
		"node_modules/pkg/index.js":      `export const pkg = 4;`,
	}
	for name, text := range files {
		path := filepath.Join(root, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	prog, diagnostics, err := LoadProgram(root, "tsconfig.json", LoadProgramOptions{})
	if err != nil || CountErrors(diagnostics) != 0 {
		t.Fatalf("load failed: %v; %v", err, diagnostics)
	}
	defer prog.Close()
	index := prog.SourceFile(filepath.Join(root, "index.ts"))
	if index == nil {
		t.Fatal("index.ts is not in the Program")
	}
	mode := prog.TSProgram.GetDefaultResolutionModeForFile(index)
	resolve := func(name string) (resolved bool, fileName string, inProgram bool) {
		resolution := shimcompiler.ResolveModuleName(prog.TSProgram, name, index.FileName(), mode)
		if resolution == nil {
			t.Fatalf("%s: the resolution is nil", name)
		}
		if !resolution.IsResolved() {
			return false, "", false
		}
		return true, string(resolution.ResolvedFileName), shimcompiler.SourceFileForResolvedModule(prog.TSProgram, resolution) != nil
	}

	// A sibling the Program holds, which index.ts does not import.
	resolved, fileName, inProgram := resolve("./loaded.js")
	if !resolved || !strings.HasSuffix(fileName, "/loaded.ts") || !inProgram {
		t.Fatalf("./loaded.js: resolved=%v file=%q inProgram=%v", resolved, fileName, inProgram)
	}
	if file := shimcompiler.SourceFileForResolvedModule(prog.TSProgram, shimcompiler.ResolveModuleName(prog.TSProgram, "./loaded.js", index.FileName(), mode)); file != prog.SourceFile(filepath.Join(root, "loaded.ts")) {
		t.Fatal("./loaded.js: the source file is not the Program's loaded.ts")
	}
	// A sibling and a package on disk that the Program never loaded.
	resolved, fileName, inProgram = resolve("./unloaded.js")
	if !resolved || !strings.HasSuffix(fileName, "/unloaded.ts") || inProgram {
		t.Fatalf("./unloaded.js: resolved=%v file=%q inProgram=%v", resolved, fileName, inProgram)
	}
	resolved, fileName, inProgram = resolve("pkg")
	if !resolved || !strings.HasSuffix(fileName, "/node_modules/pkg/index.d.ts") || inProgram {
		t.Fatalf("pkg: resolved=%v file=%q inProgram=%v", resolved, fileName, inProgram)
	}
	// A bare specifier the config's paths map onto a file the Program holds.
	resolved, fileName, inProgram = resolve("@scope/mapped")
	if !resolved || !strings.HasSuffix(fileName, "/loaded.ts") || !inProgram {
		t.Fatalf("@scope/mapped: resolved=%v file=%q inProgram=%v", resolved, fileName, inProgram)
	}
	// A name nothing provides.
	if resolved, fileName, _ = resolve("absent-package"); resolved {
		t.Fatalf("absent-package resolved to %q", fileName)
	}
}
