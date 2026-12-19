"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildNativeCompiler = buildNativeCompiler;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const ConfigJsonText_1 = require("../../internal/ConfigJsonText");
const CompilerTarget_1 = require("../../plugin/internal/source/CompilerTarget");
const SourcePluginWorkspace_1 = require("../../plugin/internal/source/SourcePluginWorkspace");
const buildSourcePlugin_1 = require("../../plugin/internal/source/buildSourcePlugin");
const SidecarEnvironment_1 = require("./sharedHost/SidecarEnvironment");
/**
 * Build (or retrieve from cache) the native ttsc compiler host binary used by
 * the in-memory API compilation paths (`compileProjectInMemory`,
 * `transformProjectInMemory`).
 *
 * The host is the `cmd/ttsc` Go entrypoint compiled with `buildSourcePlugin`
 * against the compiler target of the project's TypeScript line. By default the
 * 7.0 host builds from the ttsc module alone, whose own go.mod replaces the 7.0
 * shims; the 7.1 host overlays its bridges and facades and carries the 7.1
 * build tag. A declared `TTSC_TSGO_SOURCE` adds the project's compiler module
 * to either target. The cache key incorporates the ttsc package version and the
 * full `go.mod` contents as supplemental cache tokens. Actual source and
 * selected toolchain identity are established by the owning builder; metadata
 * labels alone do not certify every toolchain upgrade.
 *
 * @returns Absolute path to the compiled host executable.
 * @evidence contracts/common.md#principled-implementation The source-plugin artifact owner builds cmd/ttsc against the selected line and its configured compiler source. It keys the target tag and overlay content, with the package version and module text as supplemental inputs.
 * @evidence contracts/common.md#clear-and-simple-design This adapter supplies the host source, cache anchor and version tokens while buildSourcePlugin owns compilation, locking and artifact admission.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Version read fallbacks label unavailable metadata; they do not replace the owning builder's actual source/environment proof or synthesize a binary path.
 * @evidence contracts/common.md#meaningful-documentation Native prose identifies the compiler consumers and version-token inputs; separated option members distinguish project cache base, optional override and package source root.
 * @evidence contracts/performance.md#efficient-algorithms The adapter reads and parses package JSON and reads full module text on each call, with costs proportional to those bytes plus native path/I/O costs. Delegated source/environment fingerprinting, cache admission and any Go compilation remain part of this call; this adapter does not measure or bound their duration.
 * @evidence contracts/performance.md#reuse-equivalent-work The owning builder controls compiled-host reuse using source/environment identity and artifact admission. This adapter contributes package-version and full module-text tokens to that identity; fallback tokens do not independently prove equivalence and metadata reads are repeated per call.
 *
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The artifact builder owns lock, process and persistent cache lifetimes; this adapter returns the resulting path without acquiring an independent handle or history.
 *
 * @evidence contracts/portability.md#os-neutral-implementation Node path joining selects the package source directory and the owning builder selects native executable/toolchain behavior; no shell command or fixed platform executable name is constructed here.
 */
function buildNativeCompiler(options) {
    const callerEnv = SidecarEnvironment_1.SidecarEnvironment.merge(options.env ?? process.env);
    const line = options.line ?? CompilerTarget_1.CompilerTarget.resolve(options.cacheBaseDir, callerEnv);
    return (0, buildSourcePlugin_1.buildSourcePlugin)({
        baseDir: options.cacheBaseDir,
        cacheDir: options.cacheDir,
        env: CompilerTarget_1.CompilerTarget.buildEnv(callerEnv, line, options.cacheBaseDir),
        label: "compiler host",
        overlayDirs: SourcePluginWorkspace_1.SourcePluginWorkspace.withCompilerSource(SourcePluginWorkspace_1.SourcePluginWorkspace.findTtscOverlayDirs(), callerEnv),
        pluginName: "ttsc",
        quiet: true,
        source: node_path_1.default.join(options.packageRoot, "cmd", "ttsc"),
        ttscVersion: readOwnPackageVersion(options.packageRoot),
        tsgoVersion: readGoModuleVersion(options.packageRoot),
    });
}
/**
 * Read the `version` field from `package.json` inside `packageRoot`, falling
 * back to `"0.0.0"` when the file is absent or malformed.
 */
function readOwnPackageVersion(packageRoot) {
    try {
        const pkg = ConfigJsonText_1.ConfigJsonText.parse(node_fs_1.default.readFileSync(node_path_1.default.join(packageRoot, "package.json"), "utf8"));
        return typeof pkg.version === "string" ? pkg.version : "0.0.0";
    }
    catch {
        return "0.0.0";
    }
}
/**
 * Read the full contents of `go.mod` inside `packageRoot` and use it as a
 * version token for the binary cache key. Returns `"unknown"` on read error.
 *
 * Using the entire `go.mod` ensures that any dependency bump (including
 * indirect ones) invalidates the cached binary.
 */
function readGoModuleVersion(packageRoot) {
    try {
        return node_fs_1.default.readFileSync(node_path_1.default.join(packageRoot, "go.mod"), "utf8");
    }
    catch {
        return "unknown";
    }
}
//# sourceMappingURL=buildNativeCompiler.js.map