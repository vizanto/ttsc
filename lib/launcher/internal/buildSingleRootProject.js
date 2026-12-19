"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSingleRootProject = buildSingleRootProject;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const BuildExecution_1 = require("../../compiler/internal/build/BuildExecution");
const CompilerDiagnostics_1 = require("../../compiler/internal/build/CompilerDiagnostics");
const PassthroughFlags_1 = require("../../compiler/internal/build/PassthroughFlags");
const runBuild_1 = require("../../compiler/internal/build/runBuild");
const readProjectConfig_1 = require("../../compiler/internal/project/readProjectConfig");
const readEffectiveCompilerOptions_1 = require("../../compiler/internal/readEffectiveCompilerOptions");
const resolveTsgo_1 = require("../../compiler/internal/resolveTsgo");
const PRIVATE_CONFIG_OVERLAY_ENV_1 = require("../../compiler/internal/sharedHost/PRIVATE_CONFIG_OVERLAY_ENV");
const SidecarEnvironment_1 = require("../../compiler/internal/sharedHost/SidecarEnvironment");
const createCanonicalTempDirectory_1 = require("../../internal/createCanonicalTempDirectory");
const createFilesystemPathIdentityContext_1 = require("../../internal/pathIdentity/createFilesystemPathIdentityContext");
const systemTempOutsideProject_1 = require("../../internal/systemTempOutsideProject");
const hasProjectPluginEntries_1 = require("../../plugin/internal/load/hasProjectPluginEntries");
const PluginContentIdentities_1 = require("../../plugin/internal/source/PluginContentIdentities");
const SourceBuildCacheLayout_1 = require("../../plugin/internal/source/SourceBuildCacheLayout");
const isPathWithin_1 = require("../../plugin/internal/source/isPathWithin");
const pruneCacheFileRoot_1 = require("../../plugin/internal/source/pruneCacheFileRoot");
const recordCacheFileUse_1 = require("../../plugin/internal/source/recordCacheFileUse");
const SingleRootConfigPlacement_1 = require("./SingleRootConfigPlacement");
const buildSingleRootInMemory_1 = require("./buildSingleRootInMemory");
const DependencyBuildGeneration_1 = require("./runtime/DependencyBuildGeneration");
const RuntimeFilesystem_1 = require("./runtime/RuntimeFilesystem");
const runtimeCompilerArgs_1 = require("./runtimeCompilerArgs");
const runtimeEmitProfile_1 = require("./runtimeEmitProfile");
const singleRootProjectConfig_1 = require("./singleRootProjectConfig");
/**
 * Compile one TypeScript root that its owning project's file set does not
 * contain, with every compiler option of that project.
 *
 * `ttsc` selects a _file set_: a project whose `include` is `src` must emit
 * only `src` into `outDir`, and a `clear.ts`, a `build/release.ts`, or a
 * `lint.config.ts` beside the tsconfig has no business in `lib`. `ttsx` needs
 * that project's compiler options for a file it runs, not its file list. Those
 * two requirements are not in conflict, but the whole-project build cannot
 * satisfy the second, so such a root is compiled here through a project that
 * inherits every option and declares only the root. Two lanes need it: the
 * launcher's entry when the project build did not emit it, and a TypeScript
 * file the running program reaches that no build compiled.
 *
 * TypeScript 7.1 can hold the overlay beside the real config in memory.
 * `buildSingleRootInMemory` takes that route first. The command-line fallback
 * needs a config file to combine an exact file list with project options. For a
 * checked root it uses a cache below the owning config directory whose
 * intervening directories add no dependency installations. When that layout is
 * unavailable, the project compiler can read the wrapper through a VFS view
 * beside the original config on its plugin-free snapshot route. Other compilers
 * use a private mirror of the original dependency search. The emit-only lane
 * uses its private output directory. Inherited `${configDir}` compiler paths
 * retain their owner, and the temporary file is created exclusively and removed
 * after the build.
 *
 * `rootDir` is the root of the source's volume. The layout of this emit is
 * private, so `rootDir` decides nothing here but whether a file of the program
 * fits under it, and every narrower choice fails some program: the inherited
 * `rootDir` (`src`) does not contain the root, and a root that imports a
 * sibling package's source reaches outside any ancestor it shares with the
 * project. A file outside `rootDir` is TS6059 in a checked build and, in an
 * emit-only one, an output written beside the user's `.ts`. The caller finds
 * the output through `EmitOwnershipIndex` against the returned `rootDir`, so
 * the width costs nothing in precision. A `--rootDir` forwarded on the command
 * line still wins, as it does in every build, and the returned `rootDir` is
 * then that one.
 *
 * `composite` is switched off. It exists for `tsc -b`, whose project graph
 * needs every file listed, and inherited here it would reject each import of
 * the root with TS6307, since only the root is listed. Declarations go with it:
 * nothing at run time reads them, and an inherited `declarationMap` would
 * otherwise fail with TS5069 once `composite` no longer implies `declaration`.
 * An emit-only build also switches `noEmitOnError` off, since it fails only on
 * an empty output and an inherited `noEmitOnError` would turn any diagnostic
 * into one.
 *
 * @returns The project, effective `rootDir` and compiler-owned source
 *   provenance for actual written outputs. Missing provenance is not
 *   synthesized from maps.
 * @throws When the build fails. A checked build fails on any diagnostic; an
 *   emit-only build fails only when it produced no JavaScript at all.
 * @evidence contracts/common.md#principled-implementation The in-memory API route is tried first and owns its own admission. The transient extends overlay keeps configDir-sensitive anchors and starts its type search below the owning directory, through the plugin-free native VFS, or through a private mirror of the original ancestor dependencies. Effective rootDir is returned for output ownership rather than inferred from emitted filenames.
 * @evidence contracts/common.md#clear-and-simple-design This boundary selects the in-memory route when it is available and otherwise owns single-root overlay construction and cleanup, delegates project parsing/building, and isolates writable-directory diagnostics in a private helper.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Private emit layout, disabled declaration/composite products and checked versus installed-package diagnostics are runtime contract distinctions, not source patches or tests-only compiler modes.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain the in-memory route and when it is unavailable, overlay placement, wide rootDir, diagnostics and cleanup, while separately documented input members preserve their ownership facts.
 * @evidence contracts/portability.md#os-neutral-implementation Shared filesystem identity selects the source volume from resolved native identity when available and retained spelling otherwise. Normal overlay placement compares a physical cache path against the physically resolved config directory. A dependency mirror retains the original alias when its target has non-UTF-8 bytes. Overlay JSON converts only native separators, preserving literal POSIX backslashes. Exclusive creation refuses occupied names, and explicit compiler paths avoid shell interpolation.
 * @evidence contracts/performance.md#efficient-algorithms An admitted in-memory build uses one API session. The command-line route parses the original chain and restates the path options before parsing its overlay. The mirror checks original and candidate ancestry for dependency directories, then allocates one directory and at most one dependency link per original ancestor. Identity, serialization, effective-options preparation and compilation contribute path/input/output byte costs.
 * @evidence contracts/performance.md#reuse-equivalent-work One effective-options reader for this overlay and exact forwarded tokens is shared by runtime lowering, emit classification and rootDir selection, avoiding duplicate response-file compiler queries. Callers own sharing of completed build generations.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Exclusive open establishes ownership of one transient tsconfig and descriptor. The descriptor is closed before parsing. Failure and final cleanup attempt to retire the acquired overlay or its owning private mirror and links, including on partial mirror creation. Cleanup errors can leave those artifacts; the caller owns emit storage and delegated build lifetimes.
 */
function buildSingleRootProject(props) {
    const options = props.options ?? {};
    const volumeRoot = sourceVolumeRoot(props.source);
    const templateOptions = {};
    let original;
    const readOriginal = () => (original ??= (0, readProjectConfig_1.readProjectConfig)({
        cwd: props.projectRoot,
        projectRoot: options.projectRoot,
        tsconfig: props.tsconfig,
    }, templateOptions));
    const overlay = () => overlayText(props, readOriginal(), templateOptions, volumeRoot);
    const kept = props.runtime !== undefined && props.checked
        ? keepConfig(props, readOriginal, overlay)
        : undefined;
    if (kept !== undefined)
        return compile(props, options, readOriginal(), volumeRoot, kept, false, props.runtime);
    const inMemory = (0, buildSingleRootInMemory_1.buildSingleRootInMemory)({ ...props, options, volumeRoot });
    if (inMemory !== undefined)
        return inMemory;
    const configDir = node_path_1.default.dirname(readOriginal().path);
    const privateDirectory = node_path_1.default.dirname(props.emitDir);
    let fallbackDirectory;
    let virtualConfig = false;
    const acquire = (directory) => {
        node_fs_1.default.mkdirSync(directory, { recursive: true });
        const file = node_path_1.default.join(directory, `.ttsx-${props.role}.${props.key}.tsconfig.json`);
        return { file, descriptor: node_fs_1.default.openSync(file, "wx") };
    };
    let placement;
    let attemptedDirectory = privateDirectory;
    try {
        if (props.checked)
            attemptedDirectory =
                SingleRootConfigPlacement_1.SingleRootConfigPlacement.checkedDirectory(configDir);
        if (!props.checked ||
            preservesConfigTypeSearch(attemptedDirectory, configDir))
            placement = acquire(attemptedDirectory);
    }
    catch (error) {
        if (!props.checked || !SourceBuildCacheLayout_1.SourceBuildCacheLayout.refusesDefaultPath(error))
            throw unwritableConfigDirectory(error, props, attemptedDirectory);
    }
    if (placement === undefined) {
        try {
            node_fs_1.default.mkdirSync(privateDirectory, { recursive: true });
            const tsgo = (0, resolveTsgo_1.resolveTsgo)({
                cwd: readOriginal().root,
                binary: options.binary,
                env: SidecarEnvironment_1.SidecarEnvironment.merge(process.env, options.env),
            });
            virtualConfig =
                BuildExecution_1.BuildExecution.isProjectCompiler(readOriginal().root, tsgo, options.env) &&
                    !PassthroughFlags_1.PassthroughFlags.forwardsTerminalTsgoFlag(options) &&
                    !(0, hasProjectPluginEntries_1.hasProjectPluginEntries)(readOriginal(), options.plugins, options.pluginConfigDir);
            const owners = virtualConfig ? undefined : configAncestors(configDir);
            fallbackDirectory = allocatePrivateConfigDirectory(privateDirectory, readOriginal().root, configDir, owners);
            placement = acquire(owners === undefined
                ? fallbackDirectory
                : mirrorTypeSearchPath(owners, fallbackDirectory));
        }
        catch (fallbackError) {
            removePrivateConfigDirectory(fallbackDirectory);
            throw unwritableConfigDirectory(fallbackError, props, privateDirectory);
        }
    }
    const tsconfig = placement.file;
    let configDescriptor = placement.descriptor;
    try {
        try {
            node_fs_1.default.writeFileSync(configDescriptor, overlay(), "utf8");
            node_fs_1.default.closeSync(configDescriptor);
            configDescriptor = undefined;
        }
        catch (error) {
            throw unwritableConfigDirectory(error, props, node_path_1.default.dirname(tsconfig));
        }
        return compile(props, options, readOriginal(), volumeRoot, tsconfig, virtualConfig, undefined);
    }
    finally {
        if (configDescriptor !== undefined) {
            try {
                node_fs_1.default.closeSync(configDescriptor);
            }
            catch {
                // Preserve the write or close failure that reached this cleanup.
            }
        }
        if (fallbackDirectory !== undefined)
            removePrivateConfigDirectory(fallbackDirectory);
        else {
            try {
                node_fs_1.default.unlinkSync(tsconfig);
            }
            catch {
                // Preserve the result when cleanup of the acquired overlay fails.
            }
        }
    }
}
/**
 * The kept single-root config of a checked build whose result is kept in the
 * runtime build store, or `undefined` when it cannot be kept beside the owning
 * config's type search.
 *
 * A stored build is proven by replaying what its compiler read, the config it
 * was given included, so every run of the same root must give the same file:
 * one named by the owning config and the root, in the cache root's
 * `ttsx-configs` part, rewritten only when its bytes would change. Its stamps
 * are waited on until they predate a fresh clock reference, whichever run last
 * wrote or used it, so the build that reads it at once can still be stored.
 * Removing it after the build, as a per-run config is, would make every later
 * run miss. Its use is recorded only once no capture of the build can still
 * read its stamps (`compile`), since a capture refuses an input that moved
 * after the store's clock reference. That part lies below the owning config
 * whatever the run's cache root is (`SingleRootConfigPlacement`), so it is
 * collected here, where configs are kept, as the run collects its own root.
 */
function keepConfig(props, readOriginal, overlay) {
    try {
        const file = keptConfigFile(props, readOriginal());
        if (file === undefined)
            return undefined;
        const directory = node_path_1.default.dirname(file);
        (0, pruneCacheFileRoot_1.pruneCacheFileRoot)(directory);
        const text = overlay();
        let held;
        try {
            held = node_fs_1.default.readFileSync(file, "utf8");
        }
        catch (error) {
            if (!RuntimeFilesystem_1.RuntimeFilesystem.isMissingPathError(error))
                return undefined;
        }
        if (held !== text) {
            node_fs_1.default.mkdirSync(directory, { recursive: true });
            // Published by a rename, so a concurrent run reads one whole config.
            const staging = `${file}.${process.pid}.${node_crypto_1.default.randomBytes(6).toString("hex")}.tmp`;
            node_fs_1.default.writeFileSync(staging, text, { encoding: "utf8", flag: "wx" });
            try {
                node_fs_1.default.renameSync(staging, file);
            }
            catch (error) {
                node_fs_1.default.rmSync(staging, { force: true });
                throw error;
            }
        }
        // The build proves this config against a clock reference it mints next;
        // stamps in that reference's tick are refused, which would leave the run's
        // build unstored on a coarse metadata clock. That holds for this run's
        // rewrite and for another run's write or recorded use just before it.
        PluginContentIdentities_1.PluginContentIdentities.settle(file, directory);
        return file;
    }
    catch {
        // An unwritable cache keeps the build to a per-run config.
        return undefined;
    }
}
/**
 * Where the root's kept config goes: named by the owning config and the root,
 * in the `ttsx-configs` part of the cache root below the owning config, or
 * `undefined` when that part would change the config's type search.
 */
function keptConfigFile(props, original) {
    const configDir = node_path_1.default.dirname(original.path);
    const directory = SingleRootConfigPlacement_1.SingleRootConfigPlacement.keptDirectory(configDir);
    if (!preservesConfigTypeSearch(directory, configDir))
        return undefined;
    return node_path_1.default.join(directory, `.ttsx-${props.role}.${node_crypto_1.default
        .createHash("sha256")
        .update(JSON.stringify([original.path, props.source]))
        .digest("hex")
        .slice(0, 32)}.tsconfig.json`);
}
/**
 * Compile through the single-root config `tsconfig`, kept in the runtime build
 * store when `runtime` is given, and fail as the lane requires.
 */
function compile(props, options, original, volumeRoot, tsconfig, virtualConfig, runtime) {
    const configDir = node_path_1.default.dirname(original.path);
    const project = (0, readProjectConfig_1.readProjectConfig)({
        cwd: props.projectRoot,
        projectRoot: original.root,
        tsconfig,
    });
    node_fs_1.default.mkdirSync(props.emitDir, { recursive: true });
    const effectiveOptions = (0, readEffectiveCompilerOptions_1.readEffectiveCompilerOptions)(project, options.passthrough, options.binary, SidecarEnvironment_1.SidecarEnvironment.merge(process.env, options.env));
    // A kept config's use is recorded once no capture can read its stamps: at
    // once for a restored, adopted or stored build, or when the deferred
    // publication finishes. A fresh build left for parking is proven later
    // against stamps taken before its compile, so its use is recorded by the run
    // that restores or adopts it.
    let deferred = false;
    const result = (0, runBuild_1.runBuild)({
        binary: options.binary,
        checkers: options.checkers,
        cwd: props.projectRoot,
        emit: true,
        env: virtualConfig
            ? SidecarEnvironment_1.SidecarEnvironment.merge(options.env, {
                [PRIVATE_CONFIG_OVERLAY_ENV_1.PRIVATE_CONFIG_OVERLAY_ENV]: JSON.stringify([
                    project.path,
                    original.path,
                ]),
            })
            : options.env,
        cacheDir: options.cacheDir,
        outDir: props.emitDir,
        // Every output this build writes stays in ttsx's private directory: a
        // declared `declarationDir`, `tsBuildInfoFile`, or `outFile`, and any
        // output location forwarded on the command line, would otherwise land in
        // the user's tree.
        isolateOutputsTo: props.emitDir,
        passthrough: (0, runtimeCompilerArgs_1.runtimeCompilerArgs)(project, options.passthrough, options.binary, effectiveOptions),
        // A source map on the transient emit lets the serve path inline it under
        // the source URL; a project that configures its own keeps it.
        forceRuntimeSourceMap: (0, runtimeEmitProfile_1.runtimeEmitProfile)(project, options.passthrough, options.binary, effectiveOptions).forceRuntimeSourceMap,
        forceEmitProvenance: true,
        // Native plugins discover their config files from the tsconfig's
        // directory, which for a private tsconfig is ttsx's cache; anchor them
        // at the real one, as a bundler adapter's temporary overlay does.
        pluginConfigDir: options.pluginConfigDir ?? configDir,
        plugins: options.plugins,
        quiet: true,
        resolvedProject: project,
        singleThreaded: options.singleThreaded,
        skipDiagnosticsCheck: !props.checked,
        tsconfig,
        ...(runtime === undefined
            ? {}
            : {
                runtimeCacheDir: runtime.directory,
                canChangeRuntimeBuild: runtime.canChange,
                runtimeBuildRunDir: runtime.runDir,
                bundleRuntimeOutputs: true,
                ...(runtime.parkIn !== undefined
                    ? {
                        runtimePublicationRunDir: runtime.parkIn,
                        onRuntimePublicationParkRequest: () => {
                            deferred = true;
                        },
                    }
                    : {
                        deferRuntimePublication: (publication) => {
                            deferred = true;
                            runtime.defer({
                                step: () => {
                                    const progress = publication.step();
                                    if (progress === true)
                                        (0, recordCacheFileUse_1.recordCacheFileUse)(tsconfig);
                                    return progress;
                                },
                                park: () => publication.park(),
                                request: () => publication.request(),
                            });
                        },
                    }),
            }),
    });
    if (runtime !== undefined && !deferred && result.status === 0)
        (0, recordCacheFileUse_1.recordCacheFileUse)(tsconfig);
    // An emit-only build reports its diagnostics through the exit status even
    // though it wrote the JavaScript, so only an empty output fails it — the
    // same rule the dependency lane applies to the package's other files.
    const failed = props.checked
        ? result.status !== 0
        : !DependencyBuildGeneration_1.DependencyBuildGeneration.emittedAnything(props.emitDir);
    if (failed) {
        throw new Error([
            props.checked
                ? `ttsx: ${props.role} check failed for ${props.source}`
                : `ttsx: ${props.role} build produced no output for ${props.source}`,
            result.stderr ||
                result.stdout ||
                CompilerDiagnostics_1.CompilerDiagnostics.formatDiagnostics(result.diagnostics),
        ]
            .filter((line) => line.trim().length !== 0)
            .join("\n"));
    }
    // The root the compiler actually laid the outputs against: the one written
    // above unless the command line forwarded another.
    const effective = effectiveOptions?.("rootDir");
    return {
        emittedSources: result.emittedSources,
        emittedSourceProofFailures: result.emittedSourceProofFailures,
        bundledOutputs: result.bundledOutputs,
        project,
        rootDir: typeof effective === "string"
            ? node_path_1.default.resolve(project.root, effective)
            : volumeRoot,
    };
}
/**
 * The root of the source's volume, in the spelling the runtime loads it by.
 *
 * `source` already carries the one spelling the runtime decided on. tsgo
 * compares it against `rootDir` textually — `GetCommonSourceDirectory` takes
 * `rootDir` verbatim and `ContainsPath` is lexical — so a mismatch here is not
 * a near miss: the file counts as outside `rootDir`, and tsgo emits it to its
 * own source path with the extension changed instead of under `outDir`, writing
 * a `.js` and its map beside the user's `.ts` where nothing cleans them up.
 */
function sourceVolumeRoot(source) {
    return node_path_1.default.parse((0, createFilesystemPathIdentityContext_1.createFilesystemPathIdentityContext)({
        throwOnRealpathError: false,
    }).resolve(source).path).root;
}
/** The single-root config text, with the original's restated path options. */
function overlayText(props, original, templateOptions, volumeRoot) {
    const config = (0, singleRootProjectConfig_1.singleRootProjectConfig)({
        tsconfig: original.path,
        source: props.source,
        volumeRoot,
        checked: props.checked,
    });
    return JSON.stringify({
        ...config,
        compilerOptions: { ...templateOptions, ...config.compilerOptions },
    }, null, 2);
}
/** Keep the original dependency search when placing a wrapper on disk. */
function preservesConfigTypeSearch(directory, configDir) {
    const owner = node_fs_1.default.realpathSync.native(configDir);
    if (!(0, isPathWithin_1.isPathWithin)(directory, owner))
        return false;
    for (let candidate = directory; node_path_1.default.relative(owner, candidate) !== ""; candidate = node_path_1.default.dirname(candidate)) {
        if (dependencyDirectory(candidate) !== undefined)
            return false;
    }
    return true;
}
/**
 * Give a compiler reading from disk the owning config's node_modules search
 * order. The private config inherits the original options. Native type
 * discovery follows the mirrored dependency directories for automatic discovery
 * of `@types` and explicitly named packages.
 */
function mirrorTypeSearchPath(owners, privateRoot) {
    let mirror = privateRoot;
    for (const ancestor of owners) {
        mirror = node_path_1.default.join(mirror, "p");
        node_fs_1.default.mkdirSync(mirror);
        const target = dependencyDirectory(ancestor);
        if (target !== undefined)
            node_fs_1.default.symlinkSync(target, node_path_1.default.join(mirror, "node_modules"), process.platform === "win32" ? "junction" : "dir");
    }
    return mirror;
}
/** Choose a private parent whose ancestors introduce no new dependencies. */
function allocatePrivateConfigDirectory(runDirectory, projectRoot, configDir, owners) {
    const original = new Set(owners);
    const accepts = (directory) => owners === undefined ||
        configAncestors(directory).every((ancestor) => original.has(ancestor) || dependencyDirectory(ancestor) === undefined);
    const prefix = ".ttsx-config-";
    const run = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(runDirectory);
    let refusal;
    const allocate = (directory) => {
        if (!accepts(directory))
            return undefined;
        try {
            return (0, createCanonicalTempDirectory_1.createCanonicalTempDirectory)(prefix, directory);
        }
        catch (error) {
            if (!SourceBuildCacheLayout_1.SourceBuildCacheLayout.refusesDefaultPath(error))
                throw error;
            refusal ??= error;
            return undefined;
        }
    };
    const local = run.includes("\0") ? undefined : allocate(run);
    if (local !== undefined)
        return local;
    for (const { directory } of systemTempOutsideProject_1.systemTempOutsideProject.candidates(projectRoot, [
        configDir,
        ...systemTempOutsideProject_1.systemTempOutsideProject.invocationRoot(process.cwd()),
    ])) {
        if (directory === run)
            continue;
        const fallback = allocate(directory);
        if (fallback !== undefined)
            return fallback;
    }
    throw (refusal ??
        new Error(`ttsx: no private config directory preserves the type search of ${configDir}`));
}
/** The native dependency search starts at the config and walks to its root. */
function configAncestors(configDir) {
    const ancestors = [];
    for (let directory = configDir;;) {
        ancestors.push(directory);
        const parent = node_path_1.default.dirname(directory);
        if (parent === directory)
            break;
        directory = parent;
    }
    return ancestors.reverse();
}
/** Resolve a dependency directory, retaining its alias for a byte path. */
function dependencyDirectory(ancestor) {
    const candidate = node_path_1.default.join(ancestor, "node_modules");
    try {
        const target = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(candidate);
        const bytes = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(target);
        if (!node_fs_1.default.statSync(bytes ?? target).isDirectory())
            return undefined;
        return bytes === undefined ? target : candidate;
    }
    catch (error) {
        if (!RuntimeFilesystem_1.RuntimeFilesystem.isMissingPathError(error))
            throw error;
        return undefined;
    }
}
/** Retire the owned mirror and its directory links after compilation. */
function removePrivateConfigDirectory(directory) {
    if (directory === undefined)
        return;
    try {
        node_fs_1.default.rmSync(directory, { recursive: true });
    }
    catch {
        // Preserve the compiler result or acquisition failure.
    }
}
/**
 * The error for a synthesized tsconfig the filesystem refused, naming the
 * directory and what to do instead of surfacing a bare `EPERM`. Any other
 * failure is returned unchanged.
 *
 * The command-line build requires a private file for its selected root.
 */
function unwritableConfigDirectory(error, props, directory) {
    const code = error?.code;
    if (code !== "EACCES" && code !== "EPERM" && code !== "EROFS")
        return error;
    return new Error([
        `ttsx: cannot compile ${props.source} with the options of ${props.tsconfig}: ${directory} is not writable (${code}).`,
        "The file is outside that project's file set. ttsx requires writable private storage to pass the selected root to this compiler.",
        `Make the directory writable, or add the file to the project's "include" or "files".`,
        "With TypeScript 7.1 or later, a build without native plugins, a custom compiler or a response file compiles it in memory instead.",
    ].join("\n"));
}
//# sourceMappingURL=buildSingleRootProject.js.map