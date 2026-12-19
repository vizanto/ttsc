"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.compileProjectInMemory = compileProjectInMemory;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const createProjectTempDirectory_1 = require("../../internal/createProjectTempDirectory");
const hasProjectPluginEntries_1 = require("../../plugin/internal/load/hasProjectPluginEntries");
const PrivateCompilerOutput_1 = require("./PrivateCompilerOutput");
const runBuild_1 = require("./build/runBuild");
const buildNativeCompiler_1 = require("./buildNativeCompiler");
const outputText_1 = require("./outputText");
const packageRootDir_1 = require("./packageRootDir");
const parseNativeTransformOutput_1 = require("./parseNativeTransformOutput");
const readProjectConfig_1 = require("./project/readProjectConfig");
const BATCH_ENV_1 = require("./sharedHost/BATCH_ENV");
const SidecarEnvironment_1 = require("./sharedHost/SidecarEnvironment");
const inheritedSidecarEnv_1 = require("./sharedHost/inheritedSidecarEnv");
const spawnNative_1 = require("./spawnNative");
/**
 * Compile a project while capturing emitted outputs instead of placing those
 * outputs in the project tree. Compiler/plugin caches and plugin side effects
 * remain owned by their normal paths; this is not a no-filesystem-write mode.
 *
 * When no plugins are configured the native path spawns the native ttsc
 * compiler host (`cmd/ttsc api-compile`) which returns a structured JSON
 * response containing diagnostics and an output file map. When plugins are
 * present the plugin path goes through `runBuild` into a temp directory and
 * reads the files back from disk. Independent recovery checks use the same
 * private destinations, with a separate incremental-state file that is not an
 * emitted API artifact. Actual emission state remains in returned partial
 * output.
 *
 * A native response must contain a string-valued output record. Plugin output
 * storage removal is attempted before returning. If removal also fails after a
 * thrown operation failure, both are retained in an AggregateError with the
 * original cause. An unsuccessful returned build retains its diagnostics and
 * partial output in that aggregate; removal failure after success propagates
 * directly.
 *
 * @returns A map of output path → file content plus a `TtscBuildResult` with
 *   diagnostics and the exit status.
 * @evidence contracts/common.md#principled-implementation The plugin-free API host supplies a required text-output record and structured diagnostics; plugin projects use the existing build owner and read its isolated emitted files with the project's output-key convention, translating private map/state coordinates back to their original artifact locations.
 * @evidence contracts/common.md#clear-and-simple-design One router separates structured native capture from plugin-backed disk emission while project discovery, native execution and build semantics remain with their owning helpers.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Plugin discovery failure routes through the build's real diagnostic path, and an absent or malformed native output record cannot become an empty successful compile.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe both compile lanes and output-key ownership; separated return members explain diagnostics/status versus emitted content under documentation guidance.
 * @evidence contracts/performance.md#efficient-algorithms Project discovery/plugin admission and native-host source/cache construction are delegated costs of this call. The native lane captures, decodes and parses complete JSON output; the plugin lane visits E entries, sorts F paths with path-text comparison costs and reads emitted bytes once. Native I/O, compiler work, output-key text and temporary storage grow with their actual inputs; no measured lane speed ranking is claimed.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each compile observes potentially changed source and plugin effects; this API owns no proven equivalent-generation cache. The native binary builder independently reuses its valid artifact.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources Native capture cleanup is best effort in spawnNative; plugin emission owns one accepted temporary tree through finally removal, while temp acquisition has its own failure limitations. Cleanup failure propagates after success and aggregates with a thrown failure or a build outcome carrying nonzero status or error diagnostics, preserving its diagnostics and partial output rather than masking it.
 * @evidence contracts/portability.md#os-neutral-implementation Native paths use Node resolution and argument arrays; inheritedSidecarEnv owns child environment spelling and the private output owner preserves native output destinations and protocol key spelling, including literal POSIX backslashes.
 */
function compileProjectInMemory(options) {
    const cwd = node_path_1.default.resolve(options.cwd ?? process.cwd());
    const project = (0, readProjectConfig_1.readProjectConfig)({
        cwd,
        projectRoot: options.projectRoot,
        tsconfig: options.tsconfig,
    });
    if (shouldUsePluginBuild(options, project)) {
        return compileProjectWithPlugins(options, cwd, project);
    }
    const tsconfig = project.path;
    const env = (0, inheritedSidecarEnv_1.inheritedSidecarEnv)(options.env, options.binary);
    const binary = (0, buildNativeCompiler_1.buildNativeCompiler)({
        cacheBaseDir: project.root,
        cacheDir: options.cacheDir ??
            SidecarEnvironment_1.SidecarEnvironment.read(options.env, "TTSC_CACHE_DIR"),
        env,
        packageRoot: (0, packageRootDir_1.packageRootDir)(),
    });
    const res = (0, spawnNative_1.spawnNative)(binary, ["api-compile", "--cwd", project.root, "--tsconfig", tsconfig], {
        cwd: project.root,
        additionalProjectRoots: [cwd, node_path_1.default.dirname(tsconfig)],
        env: SidecarEnvironment_1.SidecarEnvironment.merge(env, { [BATCH_ENV_1.BATCH_ENV]: "1" }),
    });
    if (res.error) {
        throw new Error(`ttsc: failed to spawn native compiler host ${binary}: ${res.error.message}`);
    }
    const output = parseNativeCompileOutput((0, outputText_1.outputText)(res.stdout), (0, outputText_1.outputText)(res.stderr));
    return {
        output: output.output,
        result: {
            diagnostics: output.diagnostics,
            emittedSources: output.emittedSources,
            ...(output.compilerObservations === undefined
                ? {}
                : { compilerObservations: output.compilerObservations }),
            status: res.status ?? 1,
            stdout: "",
            stderr: (0, outputText_1.outputText)(res.stderr),
        },
    };
}
/** Return true when the project or the call-level options declare any plugins. */
function hasConfiguredPlugins(options, project) {
    return (0, hasProjectPluginEntries_1.hasProjectPluginEntries)(project, options.plugins, options.pluginConfigDir);
}
/**
 * Route plugin discovery failures through runBuild's recoverable setup path.
 * The fast native-host lane cannot surface the plugin error or run the
 * post-failure TypeScript check, while the plugin-backed lane can do both.
 */
function shouldUsePluginBuild(options, project) {
    try {
        return hasConfiguredPlugins(options, project);
    }
    catch {
        return true;
    }
}
/**
 * Plugin-backed compilation: emit into a temp directory via `runBuild`, then
 * read back every file the build wrote so they can be returned as strings.
 */
function compileProjectWithPlugins(options, cwd, project) {
    const tempRoot = (0, createProjectTempDirectory_1.createProjectTempDirectory)("ttsc-api-output-", project.root, [cwd, node_path_1.default.dirname(project.path)]);
    let outcome;
    let failed = false;
    let failure;
    try {
        const layout = PrivateCompilerOutput_1.PrivateCompilerOutput.create(project, tempRoot);
        const result = (0, runBuild_1.runBuild)({
            ...options,
            cwd,
            emit: true,
            forceListEmittedFiles: true,
            outDir: layout.destinations.outDir ?? undefined,
            privateOutputDestinations: layout.destinations,
            // Private output adds an outDir to source-adjacent projects. Pin only
            // their layout root; configured roots and bundle-only layouts retain
            // the compiler's containment and option validity.
            pinInferredRootDir: layout.pinInferredRootDir,
            quiet: true,
            resolvedProject: project,
            structuredDiagnostics: true,
            tsconfig: project.path,
        });
        outcome = {
            output: PrivateCompilerOutput_1.PrivateCompilerOutput.read(project, tempRoot, layout.originalPath, layout.destinations.tsBuildInfoFile, layout.destinations.diagnosticsTsBuildInfoFile),
            result,
        };
        return outcome;
    }
    catch (error) {
        failed = true;
        failure = error;
        throw error;
    }
    finally {
        try {
            node_fs_1.default.rmSync(tempRoot, { force: true, recursive: true });
        }
        catch (cleanupError) {
            if (failed) {
                throw new AggregateError([failure, cleanupError], "ttsc: project compilation and temporary output cleanup failed", { cause: failure });
            }
            if (outcome !== undefined &&
                (outcome.result.status !== 0 ||
                    outcome.result.diagnostics.some((diagnostic) => diagnostic.category === "error"))) {
                throw new AggregateError([outcome, cleanupError], "ttsc: unsuccessful project compilation and temporary output cleanup failed", { cause: outcome });
            }
            throw cleanupError;
        }
    }
}
/**
 * Parse the JSON envelope written by the native compiler host to stdout.
 *
 * On success returns diagnostics, output and optional emitted-source
 * provenance. Missing legacy provenance remains unknown. Malformed provenance
 * is rejected. On JSON parse failure throws a descriptive error using stderr
 * (preferred) or stdout as context, so callers see the original compiler error
 * rather than a generic JSON parse message.
 */
function parseNativeCompileOutput(stdout, stderr) {
    try {
        const parsed = JSON.parse(stdout);
        if (typeof parsed !== "object" ||
            parsed === null ||
            Array.isArray(parsed) ||
            typeof parsed.output !== "object" ||
            parsed.output === null ||
            Array.isArray(parsed.output) ||
            !Object.values(parsed.output).every((value) => typeof value === "string")) {
            throw new Error("ttsc: native compiler host returned an invalid output map");
        }
        if (parsed.emittedSources !== undefined &&
            (typeof parsed.emittedSources !== "object" ||
                parsed.emittedSources === null ||
                Array.isArray(parsed.emittedSources) ||
                !Object.entries(parsed.emittedSources).every(([output, sources]) => node_path_1.default.isAbsolute(output) &&
                    Array.isArray(sources) &&
                    sources.every((source) => typeof source === "string" && node_path_1.default.isAbsolute(source))))) {
            throw new Error("ttsc: native compiler host returned invalid emit provenance");
        }
        // The population is proof only when the host called it complete and every
        // entry is a well-formed predicate at an absolute path; anything less is
        // dropped whole, so the result is simply not provable without a compile.
        const observed = parsed.observationsComplete === true
            ? (0, parseNativeTransformOutput_1.parseGraphInputObservations)(parsed.observations)
            : {};
        return {
            diagnostics: Array.isArray(parsed.diagnostics) ? parsed.diagnostics : [],
            output: parsed.output,
            emittedSources: parsed.emittedSources,
            ...(observed.observations !== undefined &&
                observed.failures === undefined &&
                Object.keys(observed.observations).every((file) => node_path_1.default.isAbsolute(file))
                ? { compilerObservations: observed.observations }
                : {}),
        };
    }
    catch (error) {
        if (error instanceof Error && !(error instanceof SyntaxError)) {
            throw error;
        }
        throw new Error((stderr || stdout).trim() ||
            "ttsc: native compiler host returned no output");
    }
}
//# sourceMappingURL=compileProjectInMemory.js.map