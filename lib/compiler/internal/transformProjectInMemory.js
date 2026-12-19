"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.transformProjectInMemory = transformProjectInMemory;
const node_path_1 = __importDefault(require("node:path"));
const PnpmWorkspace_1 = require("../../internal/PnpmWorkspace");
const resolveNodeBinary_1 = require("../../internal/resolveNodeBinary");
const systemTempOutsideProject_1 = require("../../internal/systemTempOutsideProject");
const HostInputObservationPhase_1 = require("../../plugin/internal/load/HostInputObservationPhase");
const collectProjectHostInputs_1 = require("../../plugin/internal/load/collectProjectHostInputs");
const hashHostInputPaths_1 = require("../../plugin/internal/load/hashHostInputPaths");
const loadProjectPlugins_1 = require("../../plugin/internal/load/loadProjectPlugins");
const realpathHostInputPaths_1 = require("../../plugin/internal/load/realpathHostInputPaths");
const CompilerTarget_1 = require("../../plugin/internal/source/CompilerTarget");
const SourcePluginWorkspace_1 = require("../../plugin/internal/source/SourcePluginWorkspace");
const CompilationSnapshot_1 = require("./CompilationSnapshot");
const ResidentTransformChannel_1 = require("./ResidentTransformChannel");
const NativePluginArguments_1 = require("./build/NativePluginArguments");
const appendBuildOutput_1 = require("./build/appendBuildOutput");
const mergeEnvironmentInputs_1 = require("./build/mergeEnvironmentInputs");
const normalizeBuildOutput_1 = require("./build/normalizeBuildOutput");
const buildNativeCompiler_1 = require("./buildNativeCompiler");
const graphManifestProjections_1 = require("./input/graphManifestProjections");
const mergeHostInputs_1 = require("./mergeHostInputs");
const outputText_1 = require("./outputText");
const packageRootDir_1 = require("./packageRootDir");
const parseNativeTransformOutput_1 = require("./parseNativeTransformOutput");
const createNativeProjectContextArgs_1 = require("./project/createNativeProjectContextArgs");
const resolveBinary_1 = require("./resolveBinary");
const resolveTsgo_1 = require("./resolveTsgo");
const runNativeCheckWithObservations_1 = require("./runNativeCheckWithObservations");
const BATCH_ENV_1 = require("./sharedHost/BATCH_ENV");
const SidecarEnvironment_1 = require("./sharedHost/SidecarEnvironment");
const assertSharedHostCompatibility_1 = require("./sharedHost/assertSharedHostCompatibility");
const clearInheritedSemanticConfigPath_1 = require("./sharedHost/clearInheritedSemanticConfigPath");
const clearInheritedTsgoArgs_1 = require("./sharedHost/clearInheritedTsgoArgs");
const inheritedSidecarEnv_1 = require("./sharedHost/inheritedSidecarEnv");
const linkedNativeCheck_1 = require("./sharedHost/linkedNativeCheck");
const publishLinkedTransformPlugins_1 = require("./sharedHost/publishLinkedTransformPlugins");
const resolvePluginConfigDir_1 = require("./sharedHost/resolvePluginConfigDir");
const spawnNative_1 = require("./spawnNative");
/**
 * Transform a project and capture TypeScript source output in memory.
 *
 * When no plugins are configured the native path spawns the native ttsc
 * compiler host (`cmd/ttsc api-transform`) which returns a JSON map of
 * transformed TypeScript sources. When plugins are present:
 *
 * 1. Check-stage plugins run first and stop on a nonzero accumulated status. A
 *    linked check instead runs on the transform host's Program before the
 *    transform hooks execute.
 * 2. If there are no transform-stage plugins the host is used as the transformer.
 * 3. If transform plugins exist they are dispatched through the shared-host binary
 *    with linked plugins passed via `TTSC_LINKED_PLUGINS_JSON`.
 *
 * Explicit unavailable-observation reports survive every lane so consumers can
 * use a fresh successful result while withholding reuse. They cannot excuse a
 * content or physical witness that changed or conflicted across stages.
 * Environment variables read by the check and transform stages are unioned into
 * `environmentInputs`. Opted-in checks supply their same-generation
 * observations through a private sidecar on failure as well as success. A later
 * transform cannot restore a check's rejected proof or replace it with an
 * unavailable-input exemption. Other check hosts retain their existing
 * descriptor and declared-input observation contract rather than inheriting the
 * driver's protocol.
 *
 * Given a line to the calling thread's resident transform hosts, a shared host
 * that declares `residentTransform` answers the transform stage from a resident
 * `transform-serve` process instead of a new `transform` process; its answer is
 * the command's own status and output, so the result does not change.
 *
 * @param options Compiler context of the transform.
 * @param resident Line to the resident hosts, from a transform worker.
 * @returns A `{ result, typescript }` pair where `typescript` maps output paths
 *   to their transformed TypeScript source text, and `pluginSources` the state
 *   of every Go source directory the plugins supplied to their binaries.
 * @evidence contracts/common.md#principled-implementation An admitted linked check uses the utility host's transform Program. Other checks keep their own binaries. Witness revalidation preserves losses and conflicts across all producing stages.
 * @evidence contracts/common.md#clear-and-simple-design One router composes built-in and plugin-backed transforms; envelope parsers, environment construction, proof merging and negative-only observation limits have separate shared helpers.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing input proof cannot be repaired by a postcompile baseline; conventional deferred config reads accept only the actual native consumer's proof, while malformed required TypeScript output is a protocol error.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe transform lanes and stage ordering; separated result members distinguish output, advisory graph/dependency data, evaluation witnesses and unstable source markers under documentation guidance.
 * @evidence contracts/performance.md#efficient-algorithms Stage filtering, declared-input Sets and proof maps scale with plugin/input counts; merged paths are sorted with path-text comparison costs. Each stage can rehash/re-realpath declared inputs, serialize plugin/config records and parse complete output; discovery, native capability probes, source builds and child execution remain delegated costs of this call. The invocation snapshot adds full captured-population parsing and dirty document encoding/writes per native stage. No byte/work ceiling or measured dominant-cost ranking is asserted.
 * @evidence contracts/performance.md#reuse-equivalent-work Descriptor/source discovery precedes snapshot allocation so invocation-private paths do not vary its environment cache identity. Source-plugin artifacts are shared by their owning loader; this transform intentionally produces a current generation and gives downstream consumers the graph, source states and host witnesses required to qualify reuse.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources This router retains discovery records, per-stage proof maps and accumulated diagnostics/output until synchronous stage completion, then transfers the returned envelope. The invocation coordinator attempts identity-checked snapshot removal and propagates or aggregates removal failure. Other native capture/observation owners attempt their own cleanup; suppressed cleanup failures and descendant release remain unconfirmed where those owners do not join them. Artifact-cache retention belongs to the builder, and no stage timeout or input/output byte ceiling is supplied here.
 *
 * @evidence contracts/portability.md#os-neutral-implementation Native paths remain filesystem coordinates, child argv are arrays, and environment helpers preserve Windows key equivalence and explicit Node/tsgo/config anchors without shell parsing or native method patching.
 */
function transformProjectInMemory(options, resident) {
    const cwd = node_path_1.default.resolve(options.cwd ?? process.cwd());
    const loaded = (0, loadProjectPlugins_1.loadProjectPlugins)({
        binary: (0, resolveBinary_1.resolveBinary)({
            env: SidecarEnvironment_1.SidecarEnvironment.merge(process.env, options.env),
        }) ?? "",
        cacheDir: options.cacheDir ??
            SidecarEnvironment_1.SidecarEnvironment.read(options.env, "TTSC_CACHE_DIR"),
        cwd,
        entries: options.plugins,
        env: (0, inheritedSidecarEnv_1.inheritedSidecarEnv)(options.env, options.binary),
        pluginConfigDir: options.pluginConfigDir,
        projectRoot: options.projectRoot,
        skipStandaloneCheck: (plugins) => selectLinkedTransformCheck(plugins) !== undefined,
        tsconfig: options.tsconfig,
    });
    return CompilationSnapshot_1.CompilationSnapshot.run(options.env, loaded.project.root, [cwd, node_path_1.default.dirname(loaded.project.path)], (env) => transformWithSnapshot({ ...options, env }, loaded, resident));
}
/** Run native checks and transformation after descriptor/source discovery. */
function transformWithSnapshot(options, loaded, resident) {
    if (loaded.nativePlugins.length !== 0) {
        const { nativeHostInputs, ...transformed } = transformProjectWithPlugins(options, loaded, resident);
        // Every step below runs binaries built from these sources, so the output
        // is a function of their state, which the envelope carries for a consumer
        // to prove.
        return {
            ...transformed,
            ...discoveryManifestProjections(loaded, transformed, nativeHostInputs),
            ...(Object.keys(loaded.pluginSources).length === 0
                ? {}
                : { pluginSources: loaded.pluginSources }),
            ...(loaded.workspaceReplayRequired === true
                ? {
                    workspaceReplayRequired: true,
                    workspaceInputs: loaded.workspaceInputs,
                }
                : {}),
        };
    }
    const { nativeHostInputs, compilerLine, ...transformed } = transformProjectWithNativeHost(options, loaded.project, loaded);
    return {
        ...transformed,
        // The built-in host runs no plugin code in its Program, so the compiler
        // alone read what its graph reports; with plugins the same filesystem
        // serves plugin reads no member set bounds.
        ...(transformed.graph === undefined || compilerLine === undefined
            ? {}
            : {
                graph: (0, graphManifestProjections_1.graphManifestProjections)(transformed.graph, loaded.project.root, compilerLine),
            }),
        ...discoveryManifestProjections(loaded, transformed, nativeHostInputs),
    };
}
/**
 * The load's discovery projections that still stand beside the generation's
 * host-input hashes: an input no native stage named, whose hash is the one the
 * load recorded. A native stage that reads the manifest reads it under its own
 * rule, which the discovery member set does not bound.
 */
function discoveryManifestProjections(loaded, transformed, nativeHostInputs) {
    const native = new Set(nativeHostInputs.map((input) => node_path_1.default.resolve(input)));
    const kept = Object.entries(loaded.discoveryManifestProjections).filter(([file]) => !native.has(file) &&
        typeof loaded.hostInputHashes[file] === "string" &&
        transformed.hostInputHashes?.[file] === loaded.hostInputHashes[file]);
    return kept.length === 0
        ? {}
        : { discoveryManifestProjections: Object.fromEntries(kept) };
}
/**
 * Transform via the built-in native compiler host (`cmd/ttsc api-transform`).
 * Used when no user plugins are configured, or as the fallback transformer when
 * check-stage plugins pass and no transform-stage plugins are declared.
 */
function transformProjectWithNativeHost(options, project, baseline) {
    // Capture the project inputs before the native host observes them. Pairing a
    // post-build hash with an earlier result can bless a torn generation when a
    // config changes during the child process.
    // Plugin discovery already ran in loadProjectPlugins. The native host only
    // consumes the resolved config chain here, so dependency package manifests
    // must not become per-project universal inputs a second time.
    const projectHostInputs = (0, collectProjectHostInputs_1.collectProjectHostInputs)(project, false);
    const projectInputPhase = HostInputObservationPhase_1.HostInputObservationPhase.create();
    const projectHostInputHashes = (0, hashHostInputPaths_1.hashHostInputPaths)(projectHostInputs, projectInputPhase);
    const projectHostInputRealpaths = (0, realpathHostInputPaths_1.realpathHostInputPaths)(projectHostInputs, projectInputPhase);
    const observed = (0, mergeHostInputs_1.mergeHostInputs)(baseline, {
        hostInputs: projectHostInputs,
        hostInputHashes: projectHostInputHashes,
        hostInputRealpaths: projectHostInputRealpaths,
    }, "neither");
    const env = (0, inheritedSidecarEnv_1.inheritedSidecarEnv)(options.env, options.binary);
    const line = CompilerTarget_1.CompilerTarget.resolve(project.root, SidecarEnvironment_1.SidecarEnvironment.merge(env));
    const binary = (0, buildNativeCompiler_1.buildNativeCompiler)({
        cacheBaseDir: project.root,
        cacheDir: options.cacheDir ??
            SidecarEnvironment_1.SidecarEnvironment.read(options.env, "TTSC_CACHE_DIR"),
        env,
        line,
        packageRoot: (0, packageRootDir_1.packageRootDir)(),
    });
    const res = (0, spawnNative_1.spawnNative)(binary, ["api-transform", "--cwd", project.root, "--tsconfig", project.path], {
        additionalProjectRoots: [node_path_1.default.dirname(project.path)],
        cwd: project.root,
        env: SidecarEnvironment_1.SidecarEnvironment.merge(env, { [BATCH_ENV_1.BATCH_ENV]: "1" }),
    });
    if (res.error) {
        throw new Error(`ttsc: failed to spawn native compiler host ${binary}: ${res.error.message}`);
    }
    const output = (0, parseNativeTransformOutput_1.parseNativeTransformOutput)((0, outputText_1.outputText)(res.stdout), (0, outputText_1.outputText)(res.stderr));
    const { hostInputs, hostInputHashes, hostInputRealpaths } = (0, mergeHostInputs_1.mergeHostInputs)(observed, output, "both");
    return {
        ...envelopeSideChannels(output),
        ...(0, mergeEnvironmentInputs_1.mergeEnvironmentInputs)(output.environmentInputs),
        ...observationLimitations([
            baseline,
            {
                hostInputHashes: projectHostInputHashes,
                hostInputRealpaths: projectHostInputRealpaths,
            },
            output,
        ], hostInputHashes, hostInputRealpaths),
        hostInputHashes,
        hostInputRealpaths,
        hostInputs,
        nativeHostInputs: output.hostInputs ?? [],
        // A declared compiler source replaces the compiler the target pins.
        ...(SourcePluginWorkspace_1.SourcePluginWorkspace.compilerSourceDeclaration(env) === undefined
            ? { compilerLine: line }
            : {}),
        result: {
            diagnostics: output.diagnostics,
            status: res.status ?? 1,
            stdout: "",
            stderr: (0, outputText_1.outputText)(res.stderr),
        },
        typescript: output.typescript,
    };
}
function transformProjectWithPlugins(options, loaded, resident) {
    const { project } = loaded;
    const { checks, executable, multipleExecutables, transformers } = partitionNativePlugins(loaded.nativePlugins);
    const linkedCheck = selectLinkedTransformCheck(loaded.nativePlugins);
    const standaloneChecks = linkedCheck === undefined
        ? checks
        : checks.filter((plugin) => plugin !== linkedCheck);
    const configOrigin = (0, resolvePluginConfigDir_1.resolvePluginConfigDir)(options);
    const tsgoBinary = (0, resolveTsgo_1.resolveTsgo)({
        ...options,
        cwd: project.root,
        env: SidecarEnvironment_1.SidecarEnvironment.merge(process.env, options.env),
    }).binary;
    const checked = runNativeChecks(options, project, tsgoBinary, configOrigin, loaded.nativePlugins, standaloneChecks, loaded.identities);
    // A linked check runs inside the transform. With no intervening invocation
    // the discovery witnesses can go straight to that single boundary.
    const checkedInputs = standaloneChecks.length
        ? (0, mergeHostInputs_1.mergeHostInputs)(loaded, checked, "both", loaded.deferredHostInputs)
        : undefined;
    const checkProof = checkedInputs ?? loaded;
    const { hostInputs: checkedHostInputs, hostInputHashes: checkedHostInputHashes, hostInputRealpaths: checkedHostInputRealpaths, } = checkProof;
    const unprovenCheckInputs = checkedInputs === undefined
        ? []
        : [...checkedInputs.secondDeclared].filter((input) => !Object.hasOwn(checkedHostInputHashes, input) ||
            !Object.hasOwn(checkedHostInputRealpaths, input));
    if (checked.status !== 0) {
        return {
            ...(checked.graph === undefined ? {} : { graph: checked.graph }),
            ...(0, mergeEnvironmentInputs_1.mergeEnvironmentInputs)(checked.environmentInputs),
            ...observationLimitations([loaded, checked], checkedHostInputHashes, checkedHostInputRealpaths, unprovenCheckInputs),
            ...(checked.graph === undefined
                ? { observationsComplete: false }
                : {}),
            hostInputHashes: checkedHostInputHashes,
            hostInputRealpaths: checkedHostInputRealpaths,
            hostInputs: checkedHostInputs,
            nativeHostInputs: checked.hostInputs ?? [],
            result: checked,
            typescript: {},
        };
    }
    if (transformers.length === 0) {
        const transformed = transformProjectWithNativeHost(options, project);
        const { hostInputs, hostInputHashes, hostInputRealpaths } = (0, mergeHostInputs_1.mergeHostInputs)(checkProof, transformed, "first");
        return {
            ...envelopeSideChannels(transformed),
            ...(0, mergeEnvironmentInputs_1.mergeEnvironmentInputs)(checked.environmentInputs, transformed.environmentInputs),
            graph: mergeTransformGraphs(checked.graph, transformed.graph, checks.length),
            ...observationLimitations([loaded, checked, transformed], hostInputHashes, hostInputRealpaths, unprovenCheckInputs),
            hostInputHashes,
            hostInputRealpaths,
            hostInputs,
            nativeHostInputs: [
                ...(checked.hostInputs ?? []),
                ...transformed.nativeHostInputs,
            ],
            result: (0, appendBuildOutput_1.appendBuildOutput)(checked, transformed.result, project.root),
            typescript: transformed.typescript,
        };
    }
    if (multipleExecutables)
        (0, assertSharedHostCompatibility_1.assertSharedHostCompatibility)(transformers, "source-to-source");
    const plugin = executable ?? transformers[0];
    const transformOptions = linkedCheck === undefined
        ? options
        : {
            ...options,
            env: linkedNativeCheck_1.linkedNativeCheck.environment(options.env, createNativeArgs("check", project, undefined, linkedCheck, configOrigin).slice(1), "transform"),
        };
    const manifest = NativePluginArguments_1.NativePluginArguments.transformManifest(transformers, !executable, linkedCheck);
    const res = runNativeTransform(plugin, createNativeArgs("transform", project, manifest.argv, plugin, configOrigin), project, nativePluginEnv(transformOptions, project.root, tsgoBinary, manifest.linked, configOrigin, loaded.identities), resident, loaded.identities);
    if (res.error) {
        throw new Error(`ttsc.transform: failed to spawn ${plugin.binary}: ${res.error.message}`);
    }
    const output = (0, parseNativeTransformOutput_1.parseNativeTransformOutput)((0, outputText_1.outputText)(res.stdout), (0, outputText_1.outputText)(res.stderr));
    const result = {
        diagnostics: output.diagnostics,
        status: res.status ?? 1,
        stdout: "",
        stderr: (0, outputText_1.outputText)(res.stderr),
    };
    const { hostInputs, hostInputHashes, hostInputRealpaths } = (0, mergeHostInputs_1.mergeHostInputs)(checkProof, output, "both", checkedInputs === undefined
        ? loaded.deferredHostInputs
        : loaded.deferredHostInputs.filter((input) => !checkedInputs.secondDeclared.has(node_path_1.default.resolve(input))));
    return {
        ...envelopeSideChannels(output),
        ...(0, mergeEnvironmentInputs_1.mergeEnvironmentInputs)(checked.environmentInputs, output.environmentInputs),
        graph: mergeTransformGraphs(checked.graph, output.graph, standaloneChecks.length),
        ...observationLimitations([loaded, checked, output], hostInputHashes, hostInputRealpaths, unprovenCheckInputs),
        hostInputHashes,
        hostInputRealpaths,
        hostInputs,
        nativeHostInputs: [
            ...(checked.hostInputs ?? []),
            ...(output.hostInputs ?? []),
        ],
        result: (0, appendBuildOutput_1.appendBuildOutput)(checked, result, project.root),
        typescript: output.typescript,
    };
}
/**
 * Run the shared host's `transform` command, or have a resident host answer it
 * when the host declares `residentTransform` and the caller supplied a line to
 * the resident hosts. A resident answer is the command's status and output; a
 * busy or failed host runs the command itself.
 */
function runNativeTransform(plugin, args, project, env, resident, identities) {
    if (resident !== undefined &&
        plugin.capabilities?.residentTransform === true) {
        const answer = ResidentTransformChannel_1.ResidentTransformChannel.call(resident, {
            binary: plugin.binary,
            args: args.slice(1),
            cwd: project.root,
            env,
            linkedProjects: plugin.kind === "linked" &&
                plugin.capabilities.residentTransformProjects === true,
        }, identities);
        if (answer !== undefined)
            return answer;
    }
    return (0, spawnNative_1.spawnNative)(plugin.binary, args, {
        additionalProjectRoots: [node_path_1.default.dirname(project.path)],
        cwd: project.root,
        env,
    });
}
/**
 * Retain explicit observation limits without excusing a changed proven input. A
 * known content or physical witness that was dropped by revalidation or
 * incompatible-stage merging withdraws that path's unavailable exemption. The
 * independent global false marker still forbids complete reuse. Earlier check
 * declarations whose proof was lost also withhold a later stage's exemption.
 */
function observationLimitations(groups, retainedHashes, retainedRealpaths, rejectedInputs = []) {
    const failures = Object.create(null);
    for (const group of groups) {
        Object.assign(failures, group?.hostInputProofFailures);
    }
    for (const file of Object.keys(failures)) {
        if (groups.some((group) => (Object.hasOwn(group?.hostInputHashes ?? {}, file) &&
            group.hostInputHashes[file] !== retainedHashes[file]) ||
            (Object.hasOwn(group?.hostInputRealpaths ?? {}, file) &&
                group.hostInputRealpaths[file] !== retainedRealpaths[file])))
            delete failures[file];
    }
    // Earlier checks retain declarations after any witness conflict or loss.
    // A later stage cannot relabel that rejected proof as API unavailability.
    for (const input of rejectedInputs)
        delete failures[input];
    return {
        ...(groups.some((group) => group?.observationsComplete === false)
            ? { observationsComplete: false }
            : {}),
        ...(Object.keys(failures).length === 0
            ? {}
            : { hostInputProofFailures: failures }),
    };
}
/**
 * Collect the optional advisory envelope fields (`dependencies`,
 * `dependenciesComplete`, `graph`, `sourceMaps`, `volatile`) into a spreadable
 * object, omitting absent fields so downstream result shapes stay free of
 * `undefined` keys.
 */
function envelopeSideChannels(output) {
    return {
        ...(output.dependencies === undefined
            ? {}
            : { dependencies: output.dependencies }),
        ...(output.dependenciesComplete === undefined
            ? {}
            : { dependenciesComplete: output.dependenciesComplete }),
        ...(output.graph === undefined ? {} : { graph: output.graph }),
        ...(output.sourceMaps === undefined
            ? {}
            : { sourceMaps: output.sourceMaps }),
        ...(output.volatile === undefined ? {} : { volatile: output.volatile }),
    };
}
/**
 * Run every check-stage plugin in sequence, short-circuiting on the first
 * failure. Returns the aggregated `TtscBuildResult` (status 0 when all pass).
 */
function runNativeChecks(options, project, tsgoBinary, configOrigin, nativePlugins, checks, identities) {
    let result = {
        diagnostics: [],
        status: 0,
        stdout: "",
        stderr: "",
    };
    if (checks.length === 0)
        return result;
    const pluginsJSON = NativePluginArguments_1.NativePluginArguments.serializeNativePlugins(nativePlugins);
    const projectDirectory = node_path_1.default.dirname(project.path);
    const launch = {
        additionalProjectRoots: [projectDirectory],
        cwd: project.root,
        env: nativePluginEnv(options, project.root, tsgoBinary, [], configOrigin, identities),
    };
    const roots = [
        projectDirectory,
        ...systemTempOutsideProject_1.systemTempOutsideProject.invocationRoot(options.cwd ?? process.cwd()),
    ];
    let snapshotsComplete = true;
    for (const plugin of checks) {
        const args = createNativeArgs("check", project, pluginsJSON, plugin, configOrigin);
        const checked = (0, runNativeCheckWithObservations_1.runNativeCheckWithObservations)(plugin, (extraArgs) => {
            const res = (0, spawnNative_1.spawnNative)(plugin.binary, [...args, ...extraArgs], launch);
            if (res.error) {
                throw new Error(`ttsc.transform.check: failed to spawn ${plugin.binary}: ${res.error.message}`);
            }
            return (0, normalizeBuildOutput_1.normalizeBuildOutput)({
                status: res.status ?? 1,
                processCompletedNormally: res.status !== null && res.signal === null,
                stdout: (0, outputText_1.outputText)(res.stdout),
                stderr: (0, outputText_1.outputText)(res.stderr),
            }, project.root);
        }, "check", project.root, roots);
        snapshotsComplete &&= checked.graph?.compilationSnapshot !== undefined;
        result = (0, appendBuildOutput_1.appendBuildOutput)(result, checked, project.root);
        if (!snapshotsComplete && result.graph?.compilationSnapshot !== undefined) {
            const { compilationSnapshot: _snapshot, ...unqualified } = result.graph;
            result.graph = unqualified;
        }
        if (result.status !== 0) {
            return result;
        }
    }
    return result;
}
/** A linked check receives its manifest from the enclosing transform. */
function createNativeArgs(verb, project, pluginsJSON, plugin, pluginConfigOrigin) {
    const args = [
        verb,
        "--tsconfig=" + project.path,
        ...(pluginsJSON === undefined ? [] : ["--plugins-json=" + pluginsJSON]),
        "--cwd=" + project.root,
    ];
    if (plugin.capabilities?.projectContextArgs === true) {
        args.push(...(0, createNativeProjectContextArgs_1.createNativeProjectContextArgs)(project, pluginConfigOrigin));
    }
    return args;
}
/**
 * Build the environment for a native plugin spawn. Injects `TTSC_NODE_BINARY`,
 * `TTSC_TSGO_BINARY`, and `TTSC_TTSX_BINARY` so the sidecar can re-invoke
 * Node.js or tsgo without searching PATH, plus `TTSC_PLUGIN_CONFIG_DIR` when
 * the caller declared a plugin config anchor (an embedder compiling through a
 * generated wrapper tsconfig) so config-file discovery walks the real project
 * instead of the wrapper's temp-dir ancestry. For transform plugins, also
 * passes `TTSC_LINKED_PLUGINS_JSON` when linked sources are present. The load's
 * record store proves the Node runtime from metadata instead of streaming it
 * before every spawn of every generation (#1723). Its preexisting identity
 * directory is offered to native config loaders as scratch storage on the
 * project's volume; a nested ttsx descriptor load does not inherit the
 * descriptor-only record-root channel.
 */
function nativePluginEnv(options, projectRoot, tsgoBinary, linked, pluginConfigDir, identities) {
    const env = SidecarEnvironment_1.SidecarEnvironment.merge(process.env, {
        ...(pluginConfigDir === undefined
            ? {}
            : { TTSC_PLUGIN_CONFIG_DIR: pluginConfigDir }),
        TTSC_TTSX_BINARY: process.env.TTSC_TTSX_BINARY ??
            node_path_1.default.join(__dirname, "..", "..", "launcher", "ttsx.js"),
    }, options.env, { TTSC_TSGO_BINARY: tsgoBinary });
    const node = (0, resolveNodeBinary_1.resolveNodeBinary)(env, projectRoot, identities);
    SidecarEnvironment_1.SidecarEnvironment.write(env, BATCH_ENV_1.BATCH_ENV, "1");
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_NODE_BINARY", node);
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_PNPM_WORKSPACE_HELPER", PnpmWorkspace_1.PnpmWorkspace.helperPath);
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_NATIVE_PLUGIN_RECORD_ROOT", identities?.root);
    // The anchor is per-invocation state owned by this host: when this run
    // declared none (and the caller's env does not name one), drop any value
    // inherited from an ancestor ttsc process so a nested build never
    // mis-anchors its plugins at the outer project.
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_PLUGIN_CONFIG_DIR", SidecarEnvironment_1.SidecarEnvironment.read(options.env, "TTSC_PLUGIN_CONFIG_DIR") ??
        pluginConfigDir);
    // This lane forwards no tsgo argv of its own, so anything inherited belongs
    // to an outer ttsc run and must not reach these sidecars.
    (0, clearInheritedTsgoArgs_1.clearInheritedTsgoArgs)(env, options.env);
    (0, clearInheritedSemanticConfigPath_1.clearInheritedSemanticConfigPath)(env, options.env);
    (0, publishLinkedTransformPlugins_1.publishLinkedTransformPlugins)(env, options.env, linked);
    return env;
}
/**
 * A legacy check with no graph cannot certify the transform's shared input
 * view.
 */
function mergeTransformGraphs(checked, transformed, checks) {
    const graph = (0, appendBuildOutput_1.mergeCheckGraphs)(checked, transformed);
    if (graph === undefined ||
        checks === 0 ||
        checked?.compilationSnapshot !== undefined)
        return graph;
    const { compilationSnapshot: _snapshot, ...unqualified } = graph;
    return unqualified;
}
function partitionNativePlugins(nativePlugins) {
    const checks = [];
    const transformers = [];
    let executable;
    let multipleExecutables = false;
    for (const plugin of nativePlugins) {
        if (plugin.stage === "check")
            checks.push(plugin);
        else {
            transformers.push(plugin);
            if (plugin.kind !== "linked") {
                if (executable)
                    multipleExecutables = true;
                else
                    executable = plugin;
            }
        }
    }
    return { checks, executable, multipleExecutables, transformers };
}
/**
 * Only the utility transform host guarantees check diagnostics and host-input
 * proof publication inside `transform`. An executable transform host still
 * keeps a standalone check binary on this in-memory lane.
 */
function selectLinkedTransformCheck(nativePlugins) {
    const { checks, executable, transformers } = partitionNativePlugins(nativePlugins);
    if (transformers.length === 0 || executable !== undefined)
        return undefined;
    return checks.find((plugin) => plugin.linkedCheck);
}
//# sourceMappingURL=transformProjectInMemory.js.map