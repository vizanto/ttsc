"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkspaceTransformPlan = void 0;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const systemTempOutsideProject_1 = require("../../../internal/systemTempOutsideProject");
const RuntimeProjectOwnership_1 = require("../../../launcher/internal/runtime/RuntimeProjectOwnership");
const realPath_1 = require("../../../launcher/internal/runtime/realPath");
const HostInputObservationPhase_1 = require("../../../plugin/internal/load/HostInputObservationPhase");
const CompilerTarget_1 = require("../../../plugin/internal/source/CompilerTarget");
const touchPluginCacheEntryInUse_1 = require("../../../plugin/internal/source/touchPluginCacheEntryInUse");
const isOutsideRelativePath_1 = require("../isOutsideRelativePath");
const SidecarEnvironment_1 = require("../sharedHost/SidecarEnvironment");
const isLinkedTransform_1 = require("../sharedHost/isLinkedTransform");
const observeWorkspaceInput_1 = require("./observeWorkspaceInput");
const workspaceInputsChanged_1 = require("./workspaceInputsChanged");
/**
 * Select workspace transform chains before invoking the emitter. A checked
 * Program already supplies its source list. Otherwise, only a project whose
 * source root can reach another package needs a compiler listing. The invoking
 * project's tsconfig governs compiler options and Program membership; each
 * sibling workspace package contributes only its file-scoped emit hooks on that
 * one Program. Unsupported owners (such as whole-Program or preamble hooks)
 * keep the entry chain.
 *
 * @evidence contracts/common.md#principled-implementation Physical pnpm membership and the nearest config select each owner's plugin chain while the invoking project owns compiler options and Program membership. The driver validates hook kinds and source coverage before any write.
 * @evidence contracts/common.md#clear-and-simple-design One plan serves watch and one-shot emit. The loader resolves each project's plugins in its own context and links the union once.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Compiler membership and registered hook kinds govern eligibility independently of plugin names.
 * @evidence contracts/common.md#meaningful-documentation The prose identifies discovery, admission and fallback.
 * @evidence contracts/portability.md#os-neutral-implementation Absolute native paths preserve the compiler spelling alongside physical package identity.
 * @evidence contracts/performance.md#efficient-algorithms One directory cache, owner map and registration map serve each invocation. An unrestricted root can reach the workspace root from a child package without listing candidates. At the workspace root, bounded discovery can rule out a compiler listing even with forwarded options.
 * @evidence contracts/performance.md#reuse-equivalent-work The check supplies membership when available and one registration can serve multiple owners with distinct entry options.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Classifications expire with the build. Persistent descriptor and binary reuse belongs to the source loader.
 */
var WorkspaceTransformPlan;
(function (WorkspaceTransformPlan) {
    // Keep only the latest validated chain. Source assignments are always
    // rebuilt from this cycle's actual membership and current package links.
    const admissions = new WeakMap();
    /**
     * Return undefined when the ordinary upstream emitter owns this build.
     *
     * @evidence contracts/common.md#principled-implementation Uses the actual owner descriptors before invoking the compiler. The driver can reject an incomplete plan before writing.
     * @evidence contracts/common.md#clear-and-simple-design Every bypass delegates to the same original build or upstream fallthrough.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A disabled plugin load cannot acquire an owner or start another compiler.
     * @evidence contracts/common.md#meaningful-documentation The result distinguishes upstream fallthrough from a completed compiler action.
     * @evidence contracts/portability.md#os-neutral-implementation Temporary paths are selected outside the project and removed on success and failure.
     * @evidence contracts/performance.md#efficient-algorithms Each participating owner loads once. Repeated source registrations are indexed by physical source.
     * @evidence contracts/performance.md#reuse-equivalent-work The existing utility binary serves all covered sources. Only new libraries require one combined link.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The plan file is deleted on exit. One validated admission per watched execution survives until its replacement or release.
     */
    function* emit(options, execution, compilers, operations) {
        const ordinary = () => compilers.length === 0
            ? undefined
            : operations.build(options, execution, compilers);
        if (options.emit === false ||
            options.plugins === false ||
            options.forceEmitProvenance ||
            execution.pluginConfigDir !== undefined ||
            SidecarEnvironment_1.SidecarEnvironment.read(options.env, "TTSC_PLUGIN_CONFIG_DIR") !==
                undefined ||
            !compilers.every(isLinkedTransform_1.isLinkedTransform) ||
            (compilers.length !== 0 &&
                compilers[0].capabilities?.fileTransformProjects !== true) ||
            SidecarEnvironment_1.SidecarEnvironment.read(options.env, "TTSC_LINKED_TRANSFORM_PROJECTS") !==
                undefined)
            return ordinary();
        const inputs = options.onWorkspaceInputs === undefined ? undefined : {};
        const observe = inputs === undefined
            ? undefined
            : (paths, observed) => {
                for (const file of paths) {
                    if (inputs[file]?.startsWith("entries:"))
                        continue;
                    if (observed !== undefined)
                        inputs[file] = observed;
                    else
                        inputs[file] ??= (0, observeWorkspaceInput_1.observeWorkspaceInput)(file, "");
                }
            };
        const scope = RuntimeProjectOwnership_1.RuntimeProjectOwnership.workspaceBuild(execution.tsconfig, observe);
        try {
            const owners = new Map();
            const unowned = [];
            if (scope !== undefined &&
                (operations.files !== undefined ||
                    canReachOwner(options, execution, scope)))
                for (const file of operations.files ?? operations.sources()) {
                    if (/\.d\.[cm]?ts$/i.test(file))
                        continue;
                    const real = (0, realPath_1.realPath)(file);
                    if (real !== file)
                        observe?.([file], "realpath:" + real);
                    const owner = scope.owner(real);
                    if (owner === null)
                        unowned.push(file);
                    else {
                        let sources = owners.get(owner);
                        if (sources === undefined)
                            owners.set(owner, (sources = []));
                        sources.push(file);
                    }
                }
            if (owners.size === 0) {
                admissions.delete(execution);
                if (options.onWorkspaceSources)
                    yield options.onWorkspaceSources([]);
                return ordinary();
            }
            const admission = yield* prepare(options, execution, compilers, [...owners.keys()], operations, inputs);
            const { entries, registrations, transforms } = admission;
            const projects = [
                {
                    cwd: execution.projectRoot,
                    tsconfig: execution.tsconfig,
                    sources: [],
                },
            ];
            for (const [index, tsconfig] of admission.configs.entries()) {
                const cwd = admission.roots[index];
                const sources = owners.get(tsconfig);
                if (cwd === undefined)
                    unowned.push(...sources);
                else
                    projects.push({ cwd, tsconfig, sources });
            }
            if (projects.length === 1 || transforms.length === 0)
                return ordinary();
            const directory = (0, systemTempOutsideProject_1.systemTempOutsideProject)(execution.projectRoot, [
                node_path_1.default.dirname(execution.tsconfig),
            ]);
            const planFile = node_path_1.default.join(directory, `ttsc-transform-plan-${(0, node_crypto_1.randomUUID)()}.json`);
            try {
                node_fs_1.default.writeFileSync(planFile, JSON.stringify({
                    projects,
                    entries,
                    registrations,
                    default: 0,
                    unowned,
                }));
                if (compilers.length === 0)
                    options.onWorkspaceEmit?.();
                const result = operations.build({
                    ...options,
                    env: SidecarEnvironment_1.SidecarEnvironment.merge(options.env, {
                        TTSC_LINKED_TRANSFORM_PROJECTS: planFile,
                    }),
                }, { ...execution, nativePlugins: transforms }, transforms);
                if (inputs)
                    recordInputs(inputs, result);
                return result;
            }
            finally {
                node_fs_1.default.rmSync(planFile, { force: true });
            }
        }
        finally {
            if (inputs)
                options.onWorkspaceInputs(inputs);
        }
    }
    WorkspaceTransformPlan.emit = emit;
    function* prepare(options, execution, compilers, configs, operations, inputs) {
        const cached = admissions.get(execution);
        if (inputs &&
            options.onWorkspaceSources &&
            cached &&
            cached.compilers.length === compilers.length &&
            compilers.every((plugin, index) => plugin === cached.compilers[index]) &&
            cached.configs.length === configs.length &&
            configs.every((config, index) => config === cached.configs[index]) &&
            !(0, workspaceInputsChanged_1.workspaceInputsChanged)(cached.inputs) &&
            !(0, workspaceInputsChanged_1.workspaceInputsChanged)(cached.aliases) &&
            (cached.transforms.length === 0 ||
                node_fs_1.default.existsSync(cached.transforms[0].binary))) {
            Object.assign(inputs, cached.inputs);
            yield options.onWorkspaceSources(cached.directories);
            if (cached.transforms.length !== 0 &&
                cached.transforms[0].binary !== compilers[0]?.binary)
                (0, touchPluginCacheEntryInUse_1.touchPluginCacheEntryInUse)(cached.transforms[0].binary);
            return cached;
        }
        admissions.delete(execution);
        const roots = [];
        const entries = compilers.map(() => 0);
        const registrations = compilers.map((_, index) => index);
        const positions = new Map(compilers.map((plugin, index) => [plugin.source, index]));
        const sources = compilers.map((plugin) => plugin.source);
        const dependencies = [];
        const observed = {};
        const aliases = {};
        const watched = new Set();
        let reusable = inputs !== undefined && options.onWorkspaceSources !== undefined;
        let linker;
        const environment = {};
        const publish = options.onWorkspaceSources;
        let target = execution.pluginLoad?.compilerTarget;
        let project = 0;
        for (const tsconfig of configs) {
            let owner;
            let selected = [];
            try {
                owner = yield* operations.load(tsconfig, publish === undefined
                    ? undefined
                    : (...args) => {
                        const [directories, identities, workspace, repaired] = args;
                        selected = directories;
                        if (workspace !== undefined)
                            Object.assign(environment, workspace);
                        return publish(watched.size === 0
                            ? directories
                            : [
                                ...watched,
                                ...directories.filter((dir) => !watched.has(dir)),
                            ], identities, workspace === undefined ? undefined : { ...environment }, repaired);
                    });
            }
            catch (error) {
                if (inputs)
                    inputs[tsconfig] = (0, observeWorkspaceInput_1.observeWorkspaceInput)(tsconfig, "sha256:");
                throw error;
            }
            if (inputs) {
                // A later owner can fail before the plan is complete. Keep the
                // watch current without caching a partially loaded chain.
                reusable = recordInputs(observed, owner, inputs) && reusable;
                for (const [file, physical] of Object.entries(owner.hostInputRealpaths)) {
                    if (typeof physical === "string") {
                        const witness = "realpath:" + physical;
                        if (aliases[file] !== undefined && aliases[file] !== witness)
                            reusable = false;
                        aliases[file] = witness;
                    }
                }
                for (const directory of selected)
                    watched.add(directory);
            }
            reusable &&=
                owner.descriptorReadsDeclared &&
                    owner.discoveryInputsComplete &&
                    owner.observationsComplete !== false &&
                    !owner.workspaceReplayRequired;
            if (owner.compilerTarget !== undefined)
                target ??= CompilerTarget_1.CompilerTarget.resolve(execution.projectRoot, options.env ?? process.env, execution.identities);
            if (owner.compilerTarget !== undefined &&
                (!owner.workspace || owner.compilerTarget !== target)) {
                roots.push(undefined);
                continue;
            }
            roots.push(owner.project.root);
            ++project;
            for (const plugin of owner.workspace?.plugins ?? []) {
                let position = positions.get(plugin.source);
                if (position === undefined) {
                    position = sources.length;
                    positions.set(plugin.source, position);
                    sources.push(plugin.source);
                    linker ??= owner.workspace;
                }
                registrations.push(position);
                entries.push(project);
                dependencies.push(plugin);
            }
        }
        const directories = [...watched];
        let binary = compilers[0]?.binary;
        if (linker) {
            try {
                binary = linker.link(sources);
            }
            finally {
                const linked = linker.environment();
                if (linked) {
                    reusable = false;
                    if (publish)
                        yield publish(directories, undefined, {
                            ...environment,
                            ...linked,
                        });
                }
            }
        }
        const transforms = linker === undefined
            ? [...compilers]
            : compilers.map((plugin) => ({ ...plugin, binary: binary }));
        for (const plugin of dependencies)
            transforms.push({ ...plugin, binary: binary });
        const admission = {
            compilers,
            configs,
            roots,
            entries,
            registrations,
            transforms,
            inputs: observed,
            aliases,
            directories,
        };
        if (reusable)
            admissions.set(execution, admission);
        return admission;
    }
    function recordInputs(inputs, result, watch) {
        let complete = true;
        for (const file of result.hostInputs ?? []) {
            const hash = result.hostInputHashes?.[file];
            const observed = hash === HostInputObservationPhase_1.HostInputObservationPhase.DIRECTORY_HASH
                ? "directory"
                : typeof hash === "string"
                    ? "sha256:" + hash
                    : hash === null
                        ? "missing"
                        : (0, observeWorkspaceInput_1.observeWorkspaceInput)(file, "sha256:");
            if (hash === undefined ||
                (inputs[file] !== undefined && inputs[file] !== observed))
                complete = false;
            inputs[file] = observed;
            if (watch)
                watch[file] = observed;
        }
        return complete;
    }
    /** TypeScript-Go defaults rootDir to the selected config's directory. */
    function canReachOwner(options, execution, scope) {
        const compiler = execution.project.compilerOptions;
        const root = options.passthrough?.length || compiler.preserveSymlinks === true
            ? undefined
            : typeof compiler.rootDir === "string"
                ? (0, realPath_1.realPath)(node_path_1.default.resolve(node_path_1.default.dirname(execution.tsconfig), compiler.rootDir))
                : scope.directory;
        // A wider root can admit any member, but it cannot create a member.
        const unrestricted = root === undefined ||
            (0, isOutsideRelativePath_1.isOutsideRelativePath)(node_path_1.default.relative(scope.root, root));
        if (unrestricted && scope.root !== scope.workspaceRoot)
            return true;
        const candidates = scope.candidates();
        if (candidates === null)
            return true;
        for (const member of candidates) {
            if (member === scope.root)
                continue;
            if (unrestricted)
                return true;
            if ((0, isOutsideRelativePath_1.isOutsideRelativePath)(node_path_1.default.relative(scope.root, member)))
                continue;
            if (!(0, isOutsideRelativePath_1.isOutsideRelativePath)(node_path_1.default.relative(root, member)) ||
                !(0, isOutsideRelativePath_1.isOutsideRelativePath)(node_path_1.default.relative(member, root)))
                return true;
        }
        return false;
    }
})(WorkspaceTransformPlan || (exports.WorkspaceTransformPlan = WorkspaceTransformPlan = {}));
//# sourceMappingURL=WorkspaceTransformPlan.js.map