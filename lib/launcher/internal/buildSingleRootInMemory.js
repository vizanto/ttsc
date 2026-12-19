"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSingleRootInMemory = buildSingleRootInMemory;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const BuildExecution_1 = require("../../compiler/internal/build/BuildExecution");
const PassthroughFlags_1 = require("../../compiler/internal/build/PassthroughFlags");
const TsgoArguments_1 = require("../../compiler/internal/build/TsgoArguments");
const readProjectConfig_1 = require("../../compiler/internal/project/readProjectConfig");
const readEffectiveCompilerOptions_1 = require("../../compiler/internal/readEffectiveCompilerOptions");
const resolveTsgo_1 = require("../../compiler/internal/resolveTsgo");
const SidecarEnvironment_1 = require("../../compiler/internal/sharedHost/SidecarEnvironment");
const readCompilerOptionValues_1 = require("../../flags/readCompilerOptionValues");
const hasProjectPluginEntries_1 = require("../../plugin/internal/load/hasProjectPluginEntries");
const TypeScriptSyncApi_1 = require("./TypeScriptSyncApi");
const compilerArgsAsConfigOptions_1 = require("./compilerArgsAsConfigOptions");
const DependencyBuildGeneration_1 = require("./runtime/DependencyBuildGeneration");
const runtimeCompilerArgs_1 = require("./runtimeCompilerArgs");
const runtimeEmitProfile_1 = require("./runtimeEmitProfile");
const singleRootProjectConfig_1 = require("./singleRootProjectConfig");
/**
 * Compile one root outside its project's file set through the consuming
 * TypeScript's own API, with the single-root tsconfig held in memory, or report
 * that this build cannot take that route.
 *
 * `buildSingleRootProject` compiles such a root through a tsconfig that extends
 * the project and lists only the root. On the command line that tsconfig has to
 * exist on disk, beside the project's own when a checked build needs its
 * directory-relative lookups. TypeScript 7.1's `typescript/sync` API opens a
 * project from a snapshot whose filesystem layer holds the tsconfig instead,
 * and its emit returns the files rather than writing them. So here the tsconfig
 * always sits, in memory, beside the project's own: `${configDir}`, the default
 * `typeRoots` and every `types` entry resolve exactly as the user's config sees
 * them, and nothing is created in the user's tree.
 *
 * The compiler options are the command-line build's. The arguments that build
 * would pass after `-p` (`TsgoArguments.createTsgoBuildArgs` over the same run
 * options) are written into the in-memory tsconfig's `compilerOptions` by
 * `compilerArgsAsConfigOptions`, which keeps their precedence over the project.
 * The session compiler's own command-line parser must accept them first, so an
 * invalid argument still gets the command line's diagnostic. Outputs are
 * written into `emitDir` only; one the options would place elsewhere is not
 * written at all, as the command-line build's isolation keeps it inside. Each
 * JavaScript output's source is the one the compiler emitted it from.
 *
 * The route is unavailable, and the caller keeps the command-line build, when
 * the project's TypeScript publishes no such API (7.0), when a compiler binary
 * other than that TypeScript's own or a compiler environment is selected (the
 * binary ttsx hands its runtime is the one it resolved, so a root the running
 * program reaches is admitted like an entry), when the build would run native
 * plugins (they run inside ttsc's own host, which reads its tsconfig from
 * disk), or when its arguments cannot be carried by a tsconfig: a response
 * file, a terminal flag, or another command-line-only argument.
 *
 * The returned `project` is the owning project's parse. The in-memory tsconfig
 * changes only the file set, the output layout and declaration emission, so its
 * module options are the project's.
 *
 * @returns The build, or `undefined` when this route is unavailable.
 * @throws When the build fails, with the messages of the command-line build: a
 *   checked build fails on any diagnostic, an emit-only build only when it
 *   produced no JavaScript.
 * @evidence contracts/common.md#principled-implementation The command-line build's own argument composition supplies the options, translated into the extending config's compilerOptions where they keep command-line precedence, and validated by the consumer compiler's parseCommandLine. Diagnostics are gathered in the native report order (GetDiagnosticsOfAnyProgram: config and syntactic, then options and global, then semantic and the global diagnostics checking found, each later group only when no diagnostic beyond the config ones precedes), and the emit is the consumer compiler's own. Premise: a layer-filesystem config is parsed like one on disk at the same path, verified against typescript@7.1.0-beta and the 7.1 nightly the E2E lane installs.
 * @evidence contracts/common.md#clear-and-simple-design Admission, option translation, the API session and output writing are each one step of this function, with translation and the API surface in their own modules; the caller keeps the command-line route for every refusal.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Every unsupported build class returns undefined to the existing command-line route instead of an approximation; no consumer or fixture is special-cased and the compiler is used through its published API.
 * @evidence contracts/common.md#meaningful-documentation The prose explains the in-memory placement, option equivalence, output isolation, provenance, every refusal class and the meaning of the returned project.
 * @evidence contracts/portability.md#os-neutral-implementation Output names from the API are resolved with node:path before writing, and sources are recorded by their native real path, the spelling the command-line provenance records.
 * @evidence contracts/performance.md#efficient-algorithms The compiler package is resolved and its API loaded first, so a 7.0 project costs one package resolution and a failed export lookup before the command-line build. An admitted build then makes one project parse, one execution resolution without plugin loading, one API session with one snapshot, one diagnostic pass when checked and one emit; an emit-only build gathers diagnostics only to explain a failure.
 * @evidence contracts/performance.md#reuse-equivalent-work The project parse serves plugin admission, the runtime options and the execution context; the session's parse of the arguments precedes the single snapshot.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The API session is closed in finally on success and failure: close destroys its pipes and signals the child to terminate without waiting for its exit, and the API kills a child still alive when the process exits. Emitted text is held until written; the caller owns emitDir.
 */
function buildSingleRootInMemory(props) {
    const options = props.options;
    if ((0, readCompilerOptionValues_1.readCompilerOptionValues)(options.passthrough).responseFiles.length !== 0 ||
        (options.env !== undefined && Object.keys(options.env).length !== 0))
        return undefined;
    // Checked first: a 7.0 project, the common case, then costs one package
    // resolution before the command-line build. The package is resolved past any
    // selected binary, so the selection can be compared with it.
    const packageEnv = SidecarEnvironment_1.SidecarEnvironment.merge(process.env);
    SidecarEnvironment_1.SidecarEnvironment.write(packageEnv, "TTSC_TSGO_BINARY", undefined);
    let compiler;
    try {
        compiler = (0, resolveTsgo_1.resolveTsgo)({
            cwd: node_path_1.default.dirname(props.tsconfig),
            env: packageEnv,
        });
    }
    catch {
        // The command-line build reports a missing compiler in its own words.
        return undefined;
    }
    // ttsx hands its runtime the compiler it resolved as `TTSC_TSGO_BINARY`, so
    // only a selection naming another binary is a custom compiler.
    const selected = options.binary ?? SidecarEnvironment_1.SidecarEnvironment.read(process.env, "TTSC_TSGO_BINARY");
    if (selected && !sameFile(selected, compiler.binary))
        return undefined;
    const api = TypeScriptSyncApi_1.TypeScriptSyncApi.load(compiler.packageJson);
    if (api === undefined)
        return undefined;
    const project = (0, readProjectConfig_1.readProjectConfig)({
        cwd: props.projectRoot,
        projectRoot: options.projectRoot,
        tsconfig: props.tsconfig,
    });
    if ((0, hasProjectPluginEntries_1.hasProjectPluginEntries)(project, options.plugins, options.pluginConfigDir))
        return undefined;
    const effectiveOptions = (0, readEffectiveCompilerOptions_1.readEffectiveCompilerOptions)(project, options.passthrough, undefined, process.env);
    const runOptions = {
        checkers: options.checkers,
        cwd: props.projectRoot,
        emit: true,
        outDir: props.emitDir,
        isolateOutputsTo: props.emitDir,
        passthrough: (0, runtimeCompilerArgs_1.runtimeCompilerArgs)(project, options.passthrough, undefined, effectiveOptions),
        forceRuntimeSourceMap: (0, runtimeEmitProfile_1.runtimeEmitProfile)(project, options.passthrough, undefined, effectiveOptions).forceRuntimeSourceMap,
        plugins: options.plugins,
        pluginConfigDir: options.pluginConfigDir,
        projectRoot: options.projectRoot,
        quiet: true,
        resolvedProject: project,
        singleThreaded: options.singleThreaded,
        skipDiagnosticsCheck: !props.checked,
        tsconfig: props.tsconfig,
    };
    const execution = BuildExecution_1.BuildExecution.resolveExecutionContext(runOptions);
    if (execution.compilerSelection.inspectionError !== undefined ||
        execution.pluginSetupFailure !== undefined ||
        execution.nativePlugins.length !== 0 ||
        !sameFile(execution.tsgo.binary, compiler.binary))
        return undefined;
    const buildOptions = BuildExecution_1.BuildExecution.applyProjectNoEmit(runOptions, execution);
    if (PassthroughFlags_1.PassthroughFlags.forwardsTerminalTsgoFlag(buildOptions))
        return undefined;
    const args = TsgoArguments_1.TsgoArguments.createTsgoBuildArgs(execution, buildOptions, {
        listEmittedFiles: false,
        noEmitOnError: props.checked,
    });
    if (args[0] !== "-p" || args[1] !== execution.tsconfig)
        return undefined;
    const assigned = (0, compilerArgsAsConfigOptions_1.compilerArgsAsConfigOptions)(args.slice(2), execution.cwd);
    if (assigned === undefined)
        return undefined;
    const config = (0, singleRootProjectConfig_1.singleRootProjectConfig)({
        tsconfig: props.tsconfig,
        source: props.source,
        volumeRoot: props.volumeRoot,
        checked: props.checked,
    });
    const configFile = node_path_1.default.join(node_path_1.default.dirname(props.tsconfig), `.ttsx-${props.role}.${props.key}.tsconfig.json`);
    const session = new api.API({
        cwd: execution.cwd,
        tsserverPath: execution.tsgo.binary,
    });
    try {
        if (session.parseCommandLine(args.slice(2)).errors.length !== 0)
            return undefined;
        const snapshot = session.createSnapshot({
            openProjects: [configFile],
            fileSystem: {
                kind: "layer",
                files: {
                    [configFile]: JSON.stringify({
                        ...config,
                        compilerOptions: { ...config.compilerOptions, ...assigned },
                    }),
                },
            },
        });
        const opened = snapshot.getConfiguredProject(configFile);
        const program = opened === undefined ? undefined : snapshot.getProgram(opened.id);
        if (program === undefined)
            throw new Error(`ttsx: TypeScript did not open the ${props.role} project for ${props.source}`);
        const failure = (summary, diagnostics) => new Error([summary, api.formatDiagnostics(diagnostics, session)]
            .filter((line) => line.trim().length !== 0)
            .join("\n"));
        const checkFailure = `ttsx: ${props.role} check failed for ${props.source}`;
        if (props.checked) {
            const diagnostics = TypeScriptSyncApi_1.TypeScriptSyncApi.reportedDiagnostics(program);
            if (diagnostics.length !== 0)
                throw failure(checkFailure, diagnostics);
        }
        const emitted = program.emitToString();
        if (props.checked && (emitted.diagnostics?.length ?? 0) !== 0)
            throw failure(checkFailure, emitted.diagnostics);
        const emitDir = node_path_1.default.resolve(props.emitDir);
        const emittedSources = Object.create(null);
        const emittedSourceProofFailures = Object.create(null);
        node_fs_1.default.mkdirSync(emitDir, { recursive: true });
        for (const [fileName, file] of emitted.outputFiles) {
            const output = node_path_1.default.resolve(fileName);
            const relative = node_path_1.default.relative(emitDir, output);
            if (relative === "" ||
                relative.startsWith("..") ||
                node_path_1.default.isAbsolute(relative))
                continue;
            node_fs_1.default.mkdirSync(node_path_1.default.dirname(output), { recursive: true });
            node_fs_1.default.writeFileSync(output, file.text);
            if (!/\.(?:js|jsx|mjs|cjs)$/i.test(output))
                continue;
            const owner = physicalSource(file.sourceFileName);
            if (owner !== undefined)
                emittedSources[output] = [owner];
            else {
                emittedSources[output] = [];
                emittedSourceProofFailures[output] =
                    file.sourceFileName === undefined
                        ? "TypeScript reported no source for this output."
                        : `The source TypeScript emitted this output from no longer resolves: ${JSON.stringify(file.sourceFileName)}.`;
            }
        }
        if (!props.checked && !DependencyBuildGeneration_1.DependencyBuildGeneration.emittedAnything(emitDir))
            throw failure(`ttsx: ${props.role} build produced no output for ${props.source}`, TypeScriptSyncApi_1.TypeScriptSyncApi.reportedDiagnostics(program));
        return {
            project,
            rootDir: typeof assigned.rootDir === "string"
                ? assigned.rootDir
                : props.volumeRoot,
            emittedSources,
            emittedSourceProofFailures: Object.keys(emittedSourceProofFailures).length === 0
                ? undefined
                : emittedSourceProofFailures,
        };
    }
    finally {
        session.close();
    }
}
/** Whether two paths name the same existing file. */
function sameFile(left, right) {
    try {
        return (node_fs_1.default.realpathSync.native(node_path_1.default.resolve(left)) ===
            node_fs_1.default.realpathSync.native(node_path_1.default.resolve(right)));
    }
    catch {
        return false;
    }
}
/** The native real path of an emitted output's source, if it still exists. */
function physicalSource(fileName) {
    if (fileName === undefined)
        return undefined;
    try {
        return node_fs_1.default.realpathSync.native(node_path_1.default.resolve(fileName));
    }
    catch {
        return undefined;
    }
}
//# sourceMappingURL=buildSingleRootInMemory.js.map