"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.installRuntimeHooks = installRuntimeHooks;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const ConfigJsonText_1 = require("../../../internal/ConfigJsonText");
const E2ETrace_1 = require("../../../internal/E2ETrace");
const HostInputMetadataSignatures_1 = require("../../../plugin/internal/load/HostInputMetadataSignatures");
const moduleResolutionBaseSelects_1 = require("../../../plugin/internal/load/moduleResolutionBaseSelects");
const inlineServedSourceMap_1 = require("../inlineServedSourceMap");
const parseCommonJsExports_1 = require("../parseCommonJsExports");
const CommonJsRuntimeSource_1 = require("./CommonJsRuntimeSource");
const MemoizedProjectBuild_1 = require("./MemoizedProjectBuild");
const PluginDescriptorInputObservation_1 = require("./PluginDescriptorInputObservation");
const PluginDescriptorInputObserver_1 = require("./PluginDescriptorInputObserver");
const PluginDescriptorInputReport_1 = require("./PluginDescriptorInputReport");
const RuntimeFilesystem_1 = require("./RuntimeFilesystem");
const RuntimeLoaderCapabilities_1 = require("./RuntimeLoaderCapabilities");
const RuntimeProjectMarker_1 = require("./RuntimeProjectMarker");
const advertiseTypeScriptExtensions_1 = require("./advertiseTypeScriptExtensions");
const checkNodeRuntimeSupport_1 = require("./checkNodeRuntimeSupport");
const commonJsExportNames_1 = require("./commonJsExportNames");
const commonJsImportFacade_1 = require("./commonJsImportFacade");
const modulePhysicalPath_1 = require("./modulePhysicalPath");
const observeMappedDescriptorResolution_1 = require("./observeMappedDescriptorResolution");
const realPath_1 = require("./realPath");
const restoreStrippedNodeBuiltinScheme_1 = require("./restoreStrippedNodeBuiltinScheme");
/**
 * Install the source-loading hooks on the current (main) thread. Idempotent:
 * the preload on `NODE_OPTIONS` installs them in the entry process and in every
 * child process the program spawns, and `ttsc/register` may install them again
 * in a process that already has them.
 *
 * Prepared entries use their owner's build, including its selected transform
 * plugins, under source URLs so `__dirname`/`import.meta.url` keep source-tree
 * coordinates. Callback-prepared and direct prebuilt entry admission are
 * distinct from dependency builds and orphan recovery; this installer does not
 * certify that every dynamically loaded module has passed an entry type-check
 * gate. Three load paths:
 *
 * 1. A `.ts` belonging to the entry project: serve the pre-built emitted JS
 *    (transform plugins already applied) under the producer's captured physical
 *    source-to-written-output ownership.
 * 2. Any other raw `.ts` dependency (a published or workspace package that ships
 *    source): build its own owning `tsconfig.json` once via `runBuild` and
 *    serve the emit. A real build (not a type-strip) is required because Node's
 *    type-stripping cannot do cross-file type-only elision; a value-shaped
 *    import of a type+namespace merge survives stripping and dangles at run
 *    time.
 * 3. No owning tsconfig: use an isolated tsgo emit in the runtime module format,
 *    lowering standard decorators and CommonJS imports/exports. Type stripping
 *    remains recovery when no compiler emit is available.
 *
 * The hooks are synchronous and run on the main thread (not a loader worker):
 * that is what lets a CommonJS `require("./x")` chain reach them and what makes
 * `require.resolve(..., { paths })` inside `runBuild`'s plugin loader behave.
 *
 * Both graphs go through `registerHooks`, the supported customization API. A
 * CommonJS module an ESM `import` reaches may need an ESM facade that loads it
 * through the CommonJS loader (`commonJsImportFacade`): handed to the ESM
 * loader with source, the module's own `require()` bypasses the hooks on some
 * releases, so a nested `require("./x.js")` backed only by `x.ts` failed there.
 * Capability and entry predicates also admit direct CommonJS source lanes. One
 * reach the API lacks on some releases is `require.resolve`, which is probed
 * before installation. Served CommonJS bodies receive an owned require function
 * whose resolve member applies the same source policy on those releases. Its
 * shared extension registry preserves live registrations. Installation also
 * advertises missing CommonJS source extensions in the process registry because
 * ecosystem tools inspect it before resolution; existing handlers remain intact
 * and foreign resolver methods are never replaced.
 *
 * Direct descriptor evaluation records user preloads after hook installation.
 * Only the generated CommonJS output sibling takes Node's native resolve/load
 * path; its synchronous bootstrap suspends recording of implementation imports.
 * This does not certify startup inputs read before the hooks were installed.
 *
 * @evidence contracts/common.md#principled-implementation Resolution preserves successful Node decisions, rescues source spellings only after documented resolution fails, and serves only outputs whose ownership index names the exact source. CommonJS facades delegate native evaluation and project detected own named exports under the selected namespace capability; an owned module-local require supplies source resolution when native require.resolve bypasses public hooks.
 * @evidence contracts/common.md#clear-and-simple-design One synchronous hook owner coordinates source selection, emission ownership and descriptor observation; the entry, owning-project and orphan lanes remain explicit because they have distinct compilation premises. Private helpers carry those policies without a second foreign-resolver layer.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Public registerHooks handles resolution and loading; installation adds missing public extension entries with Node's own JavaScript handler while preserving every existing handler and resolver method. Source-extension recovery implements emitted-to-source spelling under the runtime contract, and module-local require adaptation addresses the probed public-hook difference without replacing Node methods.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe the three serving lanes, compile gates, source identity, capability-based local adaptation and extension-registry ownership; helper comments state ownership and failure effects with descriptive prose separated from tags.
 * @evidence contracts/portability.md#os-neutral-implementation Node URL conversion, native filesystem paths and physical resolution preserve OS spelling boundaries. Actual public-hook probes select runtime capabilities, native emit uses executable arguments without shell interpolation, and unresolved filesystem observation refuses reusable descriptor proof.
 * @evidence contracts/performance.md#efficient-algorithms Source ownership indexes replace repeated whole-emit scans with indexed source/native-identity queries. On runtimes whose require.resolve consults public hooks and whose loader keeps native require, CommonJS JavaScript loads pass through without reading, parsing or rewriting source, and CommonJS TypeScript loads omit CommonJsRuntimeSource.prepare. Export discovery processes source/emit bytes, reexport edges, native resolution and Set/name unions under traversal-local seen sets; separate roots can repeat traversal. Config-chain validation reads discovered inputs and shares ancestor metadata inspections within each before/after batch. Compiler identity brackets and streams executable bytes on valid lookups, refusing failed observations. Native build/name-scan/orphan paths add compilation, path/metadata/IO cost; recursive graphs remain subject to stack limits.
 * @evidence contracts/performance.md#reuse-equivalent-work Entry emits and dependency generations are shared within the current run; project/root keys include the same captured plugin policy compilation consumes, root keys also include source bytes, and orphan keys include source bytes, format, lowering policy and content-proven compiler identity. Nearest-config selection revalidates candidate existence. Descriptor candidate observation shares ancestor lstat queries and symlink-ancestor observations only within one synchronous resolution window and discards them on return; subsequent resolutions observe every candidate afresh. Project and failed-build memos still use a helper-instance module-evaluation snapshot and do not certify arbitrary mid-run config or dependency edits.
 * @evidence contracts/performance.md#bound-retention-and-release-resources This installed helper retains hooks, callback and memoized module roles/builds, growing with distinct projects, roots and export scans without an eviction cap. Synchronous isolated output/publication staging paths attempt cleanup; failed native removal can propagate or add a causal cleanup error rather than certify release. WeakMap indexes do not independently retain their build keys. Node module caches and cross-process generations have their separate retention owners.
 */
function installRuntimeHooks(options = {}) {
    if (options.prepareEntry !== undefined) {
        prepareRuntimeEntry = options.prepareEntry;
    }
    if (installed) {
        return;
    }
    assertNodeRuntimeSupport();
    // Probed before the runtime's hooks exist, so nothing the probes load is
    // served or recorded as an input of the program.
    nativeRequireResolveHooks =
        RuntimeLoaderCapabilities_1.RuntimeLoaderCapabilities.requireResolveConsultsHooks();
    CommonJsRuntimeSource_1.CommonJsRuntimeSource.configure(resolveCommonJsRequest, !nativeRequireResolveHooks);
    RuntimeLoaderCapabilities_1.RuntimeLoaderCapabilities.commonJsNamespaceCarriesModuleExports();
    // Error stacks use the served source maps. This supported switch is applied
    // only after the required public loader capabilities have been established.
    if (typeof process.setSourceMapsEnabled === "function") {
        process.setSourceMapsEnabled(true);
    }
    (0, node_module_1.registerHooks)({ load, resolve });
    (0, advertiseTypeScriptExtensions_1.advertiseTypeScriptExtensions)(require.extensions);
    PluginDescriptorInputObservation_1.PluginDescriptorInputObservation.begin(true);
    installed = true;
}
/**
 * Entry points of the runtime that run without installing its hooks.
 *
 * @evidence contracts/common.md#principled-implementation The worker reaches the same project build the hooks reach, under the same per-process selection.
 * @evidence contracts/common.md#clear-and-simple-design One member exposes the existing build; nothing is duplicated.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No separate build path exists for workers.
 * @evidence contracts/common.md#meaningful-documentation The member states its caller.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The namespace delegates every native operation.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace delegates its work.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The delegated build owns reuse.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The delegated build owns its resources.
 */
(function (installRuntimeHooks) {
    /**
     * Build `tsconfig`'s project as a dependency of the current run, exactly as a
     * module of it reaching the project would. The dependency prebuild worker
     * calls this.
     */
    function prebuild(tsconfig) {
        prebuilding = true;
        runtimeBuildPath().RuntimeBuildExplanation.speculative();
        ensureProjectBuilt(tsconfig);
    }
    installRuntimeHooks.prebuild = prebuild;
    /**
     * Store the builds the last {@link prebuild} produced or adopted, so a later
     * run restores them instead of adopting a parked build again. A build the
     * worker is stopped before storing stays with the run owner, which parks it.
     */
    async function publishPrebuilt() {
        for (const publication of prebuiltPublications.splice(0))
            for (;;) {
                const progress = publication.step();
                if (progress === true)
                    break;
                if (progress !== false)
                    await progress;
            }
    }
    installRuntimeHooks.publishPrebuilt = publishPrebuilt;
})(installRuntimeHooks || (exports.installRuntimeHooks = installRuntimeHooks = {}));
/** Publications of this prebuild worker's builds, stored after building. */
const prebuiltPublications = [];
let buildPath;
/** Build and TypeScript-serving modules, loaded on first TypeScript demand. */
function runtimeBuildPath() {
    if (buildPath === undefined) {
        const loaded = require("./RuntimeBuildPath");
        buildPath = loaded;
    }
    return buildPath;
}
let servePath;
/**
 * Entry-emit serving modules, loaded on first TypeScript demand without the
 * build chain of {@link runtimeBuildPath}, which a warm run never needs.
 */
function runtimeServePath() {
    if (servePath === undefined) {
        const loaded = require("./RuntimeServePath");
        servePath = loaded;
    }
    return servePath;
}
/**
 * Whether this process is a dependency prebuild worker, whose builds serve a
 * program but are not projects that program reached.
 */
let prebuilding = false;
/**
 * Actual public-hook coverage determines whether module-local resolve needs
 * adaptation.
 */
let nativeRequireResolveHooks = true;
/**
 * Preserve native resolution first and apply the existing source policy to an
 * owned require.
 */
function resolveCommonJsRequest(native, specifier, options, filename) {
    if (nativeRequireResolveHooks || typeof specifier !== "string")
        return native(specifier, options);
    const parents = node_path_1.default.isAbsolute(specifier)
        ? [undefined]
        : options?.paths === undefined
            ? [(0, node_url_1.pathToFileURL)(filename).href]
            : Array.isArray(options.paths) &&
                options.paths.every((entry) => typeof entry === "string")
                ? options.paths.map((entry) => (0, node_url_1.pathToFileURL)(node_path_1.default.join(node_path_1.default.resolve(entry), "index.js")).href)
                : [];
    const observations = parents.map((parent) => observePluginDescriptorResolutionCandidates(specifier, parent));
    let selected;
    try {
        try {
            let resolved = native(specifier, options);
            if (node_path_1.default.isAbsolute(resolved)) {
                selected = (0, node_url_1.pathToFileURL)(resolved).href;
                const compiled = compiledSourceOf(specifier, (0, node_url_1.pathToFileURL)(filename).href, selected);
                if (compiled !== undefined) {
                    selected = compiled;
                    resolved = (0, node_url_1.fileURLToPath)(compiled);
                }
            }
            if (selected !== undefined)
                recordPluginDescriptorResolution(specifier, parents[0], selected);
            return resolved;
        }
        catch (error) {
            for (const parent of parents) {
                const rescued = probeRescuableSpecifier(specifier, parent);
                if (rescued === null)
                    continue;
                selected = rescued;
                recordPluginDescriptorResolution(specifier, parent, rescued);
                return (0, node_url_1.fileURLToPath)(rescued);
            }
            throw error;
        }
    }
    finally {
        for (const observation of observations)
            observation.commit(selected);
    }
}
/** Source/JS extensions probed when an extensionless relative import fails. */
const RESOLVABLE_EXTENSIONS = [
    ".ts",
    ".tsx",
    ".mts",
    ".cts",
    ".js",
    ".mjs",
    ".cjs",
];
/** Union of the ttsx rescue probes and Node's built-in CommonJS probes. */
const DESCRIPTOR_PROBE_EXTENSIONS = [
    ...RESOLVABLE_EXTENSIONS,
    ".json",
    ".node",
];
/** TypeScript source extensions these hooks compile. */
const TYPESCRIPT_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts"];
/**
 * Throw an actionable version error when the current Node.js cannot run the
 * ttsx source runtime. Guards the hook-installation boundary directly (a child
 * or grandchild that inherits the runtime preload under an unsupported Node) so
 * the failure is diagnosed here instead of surfacing as a bare `TypeError:
 * registerHooks is not a function`.
 */
function assertNodeRuntimeSupport() {
    const message = (0, checkNodeRuntimeSupport_1.checkNodeRuntimeSupport)(process.versions.node);
    if (message !== null) {
        throw new Error(message);
    }
}
let installed = false;
let prepareRuntimeEntry;
/** TypeScript URLs resolved at a JavaScript-to-TypeScript entry boundary. */
const runtimeEntryUrls = new Set();
/**
 * The process entry, where Node's ESM loader opens it: resolved with no parent
 * and without the `require` condition, as an `--import` preload makes Node run
 * every entry. A CommonJS entry is handed to Node with its source rather than
 * as the facade, so Node loads it as the main module.
 */
const esmEntryUrls = new Set();
/**
 * CommonJS modules the ESM loader evaluates from their source on a runtime
 * whose `require` is then Node's narrower one
 * (`RuntimeLoaderCapabilities.hookedCommonJsImportKeepsRequire`).
 */
const narrowRequireUrls = new Set();
/**
 * Modules a {@link narrowRequireUrls} module asks for. That `require` loads
 * through the ESM loader and accepts only a module Node evaluates as CommonJS,
 * so a CommonJS module it asks for is handed to Node with its source, never as
 * the facade, which is an ES module.
 */
const narrowRequestedUrls = new Set();
/**
 * Rescue an extensionless or directory relative specifier that Node's resolver
 * rejected. Only runs after `nextResolve` throws, so a successful resolution is
 * never perturbed; a genuinely missing module finds no candidate and the
 * original error is rethrown, preserving `ERR_MODULE_NOT_FOUND`.
 */
function resolve(specifier, context, nextResolve) {
    // The generated file belongs to the evaluator. Other roots, including user
    // --import preloads, retain ordinary resolution and input observations.
    if (isDescriptorEvaluatorBootstrap(specifier))
        return nextResolve(specifier, context);
    const candidates = observePluginDescriptorResolutionCandidates(specifier, context.parentURL);
    // The URL the resolution settled on, or `undefined` while it has not: a
    // resolution that throws probed every candidate, so all of them are kept.
    let selected;
    try {
        let result;
        try {
            result = rememberRuntimeEntry((0, restoreStrippedNodeBuiltinScheme_1.restoreStrippedNodeBuiltinScheme)(specifier, nextResolve(specifier, context)), context);
            const compiled = compiledSourceOf(specifier, context.parentURL, result.url);
            if (compiled !== undefined)
                result = { shortCircuit: true, url: compiled };
        }
        catch (error) {
            const rescued = probeRescuableSpecifier(specifier, context.parentURL);
            if (rescued === null) {
                throw error;
            }
            result = rememberRuntimeEntry({ shortCircuit: true, url: rescued }, context);
        }
        selected = result.url;
        recordPluginDescriptorResolution(specifier, context.parentURL, result.url);
        const moduleApi = CommonJsRuntimeSource_1.CommonJsRuntimeSource.moduleSource();
        if (!nativeRequireResolveHooks &&
            result.url === "node:module" &&
            context.parentURL !== moduleApi.url &&
            !isDescriptorEvaluatorBootstrap(context.parentURL ?? ""))
            return { shortCircuit: true, url: moduleApi.url };
        rememberCommonJsImportRole(result.url, context);
        return result;
    }
    finally {
        candidates.commit(selected);
    }
}
/**
 * Fingerprint every path whose state can redirect one descriptor import, and
 * report the ones the resolution could have read once it settles.
 *
 * The fingerprints are taken before the real resolver runs. Reporting
 * candidates only after the descriptor finished would pair an earlier
 * descriptor result with later file state when a higher-priority candidate
 * appeared during evaluation. They are reported only when the resolution
 * settles, because a bare specifier's search stops at the first root whose
 * package it selects (`moduleResolutionBaseSelects`): the roots after it were
 * never read, and a missing candidate there, proven absent by the metadata of a
 * directory as busy as a home directory, would cost the descriptor its cache
 * proof for a path that cannot have steered it. A resolution that fails read
 * every root, so `commit(undefined)` reports them all.
 */
function observePluginDescriptorResolutionCandidates(specifier, parentURL) {
    const inactive = { commit: () => undefined };
    if (process.env.TTSC_PLUGIN_DESCRIPTOR_INPUTS_ACTIVE !== "1")
        return inactive;
    if ((0, node_module_1.isBuiltin)(specifier) || specifier.startsWith("node:"))
        return inactive;
    const parent = runtimeFilePath(parentURL);
    if (parent === undefined)
        return inactive;
    // Mapped targets use the shared recorder's earlier witnesses. A later
    // candidate read cannot replace a proof withdrawn during this window.
    if (specifier.startsWith("#")) {
        const observation = (0, observeMappedDescriptorResolution_1.observeMappedDescriptorResolution)(specifier, parent, DESCRIPTOR_PROBE_EXTENSIONS);
        return {
            commit: (selectedURL) => {
                PluginDescriptorInputReport_1.PluginDescriptorInputReport.append(observation
                    .commit(selectedURL === undefined
                    ? undefined
                    : runtimeFilePath(selectedURL))
                    .map((record) => `${JSON.stringify({ parent, ...record })}\n`));
            },
        };
    }
    // Candidates of a relative or absolute specifier, and those of each search
    // root of a bare one, in search order.
    const window = PluginDescriptorInputObserver_1.PluginDescriptorInputObserver.createWindow();
    const local = [];
    const roots = [];
    let lines = local;
    const recorded = new Set();
    const record = (candidate) => {
        const resolved = node_path_1.default.resolve(candidate);
        if (recorded.has(resolved))
            return undefined;
        recorded.add(resolved);
        const observed = window.observe({
            parent,
            resolved,
        }, false, () => PluginDescriptorInputObservation_1.PluginDescriptorInputObservation.invalidate());
        lines.push(...observed.lines);
        return observed.missing;
    };
    const commit = (selectedURL) => {
        const selected = selectedURL === undefined ? undefined : runtimeFilePath(selectedURL);
        const reached = roots.findIndex((root) => (0, moduleResolutionBaseSelects_1.moduleResolutionBaseSelects)(root.directory, selected, DESCRIPTOR_PROBE_EXTENSIONS));
        PluginDescriptorInputReport_1.PluginDescriptorInputReport.append([
            ...local,
            ...(reached === -1 ? roots : roots.slice(0, reached + 1)).flatMap((root) => root.lines),
        ]);
    };
    const recordManifestTargets = (value, directory, allowBare = false) => {
        if (typeof value === "string") {
            if (value !== "" &&
                (allowBare || value.startsWith("./") || value.startsWith("../"))) {
                recordBase(node_path_1.default.resolve(directory, value));
            }
            return;
        }
        if (Array.isArray(value)) {
            for (const item of value) {
                recordManifestTargets(item, directory, allowBare);
            }
            return;
        }
        if (value !== null && typeof value === "object") {
            for (const item of Object.values(value)) {
                recordManifestTargets(item, directory, allowBare);
            }
        }
    };
    const recordPackageManifests = (file) => {
        for (let directory = node_path_1.default.dirname(file);; directory = node_path_1.default.dirname(directory)) {
            const manifest = node_path_1.default.join(directory, "package.json");
            const missing = record(manifest);
            if (missing !== true && RuntimeFilesystem_1.RuntimeFilesystem.isFile(manifest))
                return;
            const parentDirectory = node_path_1.default.dirname(directory);
            if (parentDirectory === directory)
                return;
        }
    };
    const localBases = (value) => {
        if (value.startsWith("file:"))
            return [(0, node_url_1.fileURLToPath)(value)];
        const raw = node_path_1.default.resolve(node_path_1.default.dirname(parent), value);
        const suffixStart = value.search(/[?#]/);
        if (suffixStart === -1)
            return [raw];
        const pathname = value.slice(0, suffixStart);
        return pathname === ""
            ? [raw]
            : [...new Set([raw, node_path_1.default.resolve(node_path_1.default.dirname(parent), pathname)])];
    };
    const bases = new Set();
    const recordBase = (base) => {
        const resolvedBase = node_path_1.default.resolve(base);
        if (bases.has(resolvedBase))
            return;
        bases.add(resolvedBase);
        record(resolvedBase);
        for (const candidate of typescriptSourcesForJavaScriptSpecifier(resolvedBase)) {
            record(candidate);
        }
        for (const extension of DESCRIPTOR_PROBE_EXTENSIONS) {
            record(resolvedBase + extension);
        }
        const manifestFile = node_path_1.default.join(resolvedBase, "package.json");
        const manifestMissing = record(manifestFile);
        for (const extension of DESCRIPTOR_PROBE_EXTENSIONS) {
            record(node_path_1.default.join(resolvedBase, `index${extension}`));
        }
        if (manifestMissing !== true) {
            try {
                const manifest = ConfigJsonText_1.ConfigJsonText.parse(node_fs_1.default.readFileSync(manifestFile, "utf8"));
                recordManifestTargets(manifest.exports, resolvedBase);
                recordManifestTargets(manifest.module, resolvedBase, true);
                recordManifestTargets(manifest.main, resolvedBase, true);
            }
            catch {
                // The real resolver owns malformed package diagnostics.
            }
        }
    };
    if (specifier.startsWith(".") ||
        node_path_1.default.isAbsolute(specifier) ||
        specifier.startsWith("file:")) {
        try {
            for (const base of localBases(specifier)) {
                recordPackageManifests(base);
                if (RuntimeFilesystem_1.RuntimeFilesystem.isFile(base))
                    record(base);
                else
                    recordBase(base);
            }
        }
        catch {
            // The real resolver owns invalid URL spellings.
        }
        return { commit };
    }
    const parts = specifier.split("/");
    const packageParts = parts[0]?.startsWith("@")
        ? parts.slice(0, 2)
        : parts.slice(0, 1);
    if (packageParts.some((part) => part === undefined || part === "")) {
        return { commit };
    }
    const packageName = packageParts.join("/");
    const subpath = parts.slice(packageParts.length);
    for (const searchPath of (0, node_module_1.createRequire)(parent).resolve.paths(specifier) ??
        []) {
        const packageDirectory = node_path_1.default.join(searchPath, packageName);
        const root = { directory: packageDirectory, lines: [] };
        roots.push(root);
        lines = root.lines;
        recordBase(packageDirectory);
        if (subpath.length !== 0) {
            recordBase(node_path_1.default.join(packageDirectory, ...subpath));
        }
        // CommonJS resolution continues past an existing but unusable package
        // directory. Fingerprint every search root before the resolver runs so a
        // farther selected package retains evaluation-time hashes for its
        // superseding candidates.
    }
    return { commit };
}
/**
 * Report one resolved descriptor edge to the parent loader. The channel is
 * active for direct-evaluator user preloads after hook installation. The exact
 * generated evaluator entry bypasses these hooks and suspends recording only
 * while its synchronous implementation imports load; descriptor imports then
 * resume it. A selected file needs positive content and physical proof even
 * when an earlier candidate enumeration did not name it.
 */
function recordPluginDescriptorResolution(specifier, parentURL, resolvedURL) {
    if (process.env.TTSC_PLUGIN_DESCRIPTOR_INPUTS_ACTIVE !== "1")
        return;
    const resolved = runtimeFilePath(resolvedURL);
    if (resolved === undefined)
        return;
    const parent = runtimeFilePath(parentURL);
    const window = PluginDescriptorInputObserver_1.PluginDescriptorInputObserver.createWindow();
    const invalidate = () => PluginDescriptorInputObservation_1.PluginDescriptorInputObservation.invalidate();
    const lines = [
        ...window.observe({
            ...(parent === undefined ? {} : { parent }),
            resolved,
            specifier,
        }, true, invalidate).lines,
    ];
    for (let directory = node_path_1.default.dirname(resolved);; directory = node_path_1.default.dirname(directory)) {
        const manifest = node_path_1.default.join(directory, "package.json");
        const observed = window.observe({
            ...(parent === undefined ? {} : { parent }),
            resolved: manifest,
        }, false, invalidate);
        lines.push(...observed.lines);
        if (!observed.missing && RuntimeFilesystem_1.RuntimeFilesystem.isFile(manifest))
            break;
        const parentDirectory = node_path_1.default.dirname(directory);
        if (parentDirectory === directory)
            break;
    }
    PluginDescriptorInputReport_1.PluginDescriptorInputReport.append(lines);
}
function recordPluginDescriptorInput(record, requirePresent = false) {
    if (process.env.TTSC_PLUGIN_DESCRIPTOR_INPUTS_ACTIVE !== "1")
        return;
    const observed = PluginDescriptorInputObserver_1.PluginDescriptorInputObserver.observe(record, requirePresent, () => PluginDescriptorInputObservation_1.PluginDescriptorInputObservation.invalidate());
    PluginDescriptorInputReport_1.PluginDescriptorInputReport.append(observed.lines);
}
function pluginDescriptorInputRealpath(file) {
    try {
        return RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(file);
    }
    catch {
        return null;
    }
}
function pluginDescriptorInputHash(file) {
    try {
        const info = node_fs_1.default.statSync(file);
        if (info.isDirectory()) {
            return PLUGIN_DESCRIPTOR_DIRECTORY_HASH;
        }
        const content = info.isFile()
            ? RuntimeFilesystem_1.RuntimeFilesystem.readObservedRegularFile(file)
            : undefined;
        return content === undefined
            ? null
            : node_crypto_1.default.createHash("sha256").update(content).digest("hex");
    }
    catch {
        return null;
    }
}
/** Stable public fingerprint for an existing directory candidate's kind. */
const PLUGIN_DESCRIPTOR_DIRECTORY_HASH = node_crypto_1.default
    .createHash("sha256")
    .update("ttsc:host-input:directory\0")
    .digest("hex");
function runtimeFilePath(value) {
    if (value === undefined)
        return undefined;
    if (value.startsWith("file:")) {
        try {
            return node_path_1.default.resolve((0, node_url_1.fileURLToPath)(value));
        }
        catch {
            return undefined;
        }
    }
    return node_path_1.default.isAbsolute(value) ? node_path_1.default.resolve(value) : undefined;
}
/**
 * Record what a resolution that did not go through `require()` means for how a
 * CommonJS module it reaches is handed to Node: the process entry, or a module
 * a narrow `require` asked for ({@link narrowRequestedUrls}).
 */
function rememberCommonJsImportRole(url, context) {
    if (hasCondition(context, "require"))
        return;
    if (context.parentURL === undefined)
        esmEntryUrls.add(url);
    else if (narrowRequireUrls.has(context.parentURL))
        narrowRequestedUrls.add(url);
}
/** Remember an ESM root until its synchronous load hook prepares the project. */
function rememberRuntimeEntry(result, context) {
    if (result.url.startsWith("file:") &&
        isTypeScriptSource((0, node_url_1.fileURLToPath)(result.url)) &&
        (context.parentURL === undefined ||
            !context.parentURL.startsWith("file:") ||
            !isTypeScriptSource((0, node_url_1.fileURLToPath)(context.parentURL)))) {
        runtimeEntryUrls.add(result.url);
    }
    return result;
}
const projectBuilds = new MemoizedProjectBuild_1.MemoizedProjectBuild();
const commonJsNameScanMetadata = new Map();
/**
 * The latest small project output an export-name scan read, until the module's
 * load takes it or another scan replaces it. The emit already lives on disk.
 */
let scannedProjectSource;
function load(url, context, nextLoad) {
    const moduleApi = CommonJsRuntimeSource_1.CommonJsRuntimeSource.moduleSource();
    if (url === moduleApi.url)
        return { shortCircuit: true, format: "module", source: moduleApi.source };
    // Preserve Node's file-entry evaluation without facade/export-name scans of
    // the owned bootstrap or observations of its temporary path and manifests.
    if (isDescriptorEvaluatorBootstrap(url))
        return nextLoad(url, context);
    if (!url.startsWith("file:")) {
        return nextLoad(url, context);
    }
    const filename = (0, node_url_1.fileURLToPath)(url);
    if (!isTypeScriptSource(filename)) {
        return loadJavaScript(url, filename, context, nextLoad);
    }
    // Resolved once: the entry test and every serving lane ask about the same
    // physical file.
    const real = (0, modulePhysicalPath_1.modulePhysicalPath)(filename);
    const served = resolveServedSource(filename, url, runtimeEntryUrls.delete(url) || isProcessEntry(real), real);
    const format = runtimeServePath().RuntimeModuleFormat.moduleFormat(filename, served.moduleOptions);
    // An ESM import of a CommonJS source gets the facade, which loads the module
    // through the CommonJS loader, through the selected public CommonJS load boundary
    // (`commonJsImportFacade`); entry predicates can instead admit served source.
    if (format === "commonjs" && !hasCondition(context, "require")) {
        if (servesCommonJsFromSource(url)) {
            if (process.env.TTSC_E2E_TRACE)
                E2ETrace_1.E2ETrace.runtimePreparation(served.source, filename, format, "ttsx-commonjs-source-import", {
                    emittedFile: served.emittedFile,
                    moduleOptions: served.moduleOptions,
                    sourceFile: served.sourceFile,
                    selectedTsconfig: served.selectedTsconfig,
                    buildScope: served.buildScope,
                });
            return {
                format,
                shortCircuit: true,
                source: !nativeRequireResolveHooks || narrowRequireUrls.has(url)
                    ? CommonJsRuntimeSource_1.CommonJsRuntimeSource.prepare(served.source, filename, 
                    // Owned emits are compiler-printed; an orphan can be stripped text.
                    served.emittedFile !== undefined)
                    : served.source,
            };
        }
        return {
            format: "module",
            shortCircuit: true,
            source: (0, commonJsImportFacade_1.commonJsImportFacade)(url, filename, runtimeCommonJsExportNames(served.sourceFile ?? filename, served.source), RuntimeLoaderCapabilities_1.RuntimeLoaderCapabilities.commonJsNamespaceCarriesModuleExports()),
        };
    }
    if (process.env.TTSC_E2E_TRACE)
        E2ETrace_1.E2ETrace.runtimePreparation(served.source, filename, format, format === "commonjs"
            ? "ttsx-commonjs-source-load"
            : "ttsx-esm-source-load", {
            emittedFile: served.emittedFile,
            moduleOptions: served.moduleOptions,
            sourceFile: served.sourceFile,
            selectedTsconfig: served.selectedTsconfig,
            buildScope: served.buildScope,
        });
    return {
        format,
        shortCircuit: true,
        source: format === "commonjs" && !nativeRequireResolveHooks
            ? CommonJsRuntimeSource_1.CommonJsRuntimeSource.prepare(served.source, filename, 
            // Owned emits are compiler-printed; an orphan can be stripped text.
            served.emittedFile !== undefined)
            : served.source,
    };
}
/**
 * Load a JavaScript module, handing a CommonJS one an ESM import reaches to the
 * CommonJS loader through the facade where Node would otherwise evaluate it
 * with its narrower `require`. A runtime that gives a hook-served CommonJS
 * module that `require` gives it to every CommonJS module an import reaches
 * once any load hook exists, so without the facade such a module had no
 * `require.cache`, `require.extensions` or `require.resolve.paths`, and could
 * not `require()` a TypeScript source.
 */
function loadJavaScript(url, filename, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (loaded.format !== "commonjs")
        return loaded;
    const keepsRequire = hasCondition(context, "require") ||
        RuntimeLoaderCapabilities_1.RuntimeLoaderCapabilities.hookedCommonJsImportKeepsRequire();
    // When Node already keeps full native require and require.resolve consults
    // public hooks, CommonJsRuntimeSource adaptation is a no-op; pass through
    // without reading, parsing or rewriting every loaded CommonJS module (except
    // reading source to emit the opt-in E2E trace when TTSC_E2E_TRACE is set).
    if (keepsRequire && nativeRequireResolveHooks && !process.env.TTSC_E2E_TRACE)
        return loaded;
    const source = typeof loaded.source === "string"
        ? loaded.source
        : loaded.source !== undefined && loaded.source !== null
            ? Buffer.from(loaded.source).toString("utf8")
            : readFileOrNull(filename);
    if (source === null)
        return loaded;
    if (keepsRequire && nativeRequireResolveHooks) {
        E2ETrace_1.E2ETrace.runtimePreparation(source, filename, loaded.format, "ttsx-commonjs-javascript-load");
        return loaded;
    }
    if (keepsRequire || servesCommonJsFromSource(url)) {
        const preparedSource = (0, inlineServedSourceMap_1.inlineServedSourceMap)(source, filename, filename);
        if (process.env.TTSC_E2E_TRACE)
            E2ETrace_1.E2ETrace.runtimePreparation(preparedSource, filename, loaded.format, "ttsx-commonjs-javascript-load");
        return {
            ...loaded,
            shortCircuit: true,
            source: CommonJsRuntimeSource_1.CommonJsRuntimeSource.prepare(preparedSource, filename),
        };
    }
    return {
        format: "module",
        shortCircuit: true,
        source: (0, commonJsImportFacade_1.commonJsImportFacade)(url, filename, runtimeCommonJsExportNames(filename, source), RuntimeLoaderCapabilities_1.RuntimeLoaderCapabilities.commonJsNamespaceCarriesModuleExports()),
    };
}
/**
 * Whether a CommonJS module an ESM import reached is handed to Node with its
 * source rather than as the facade: the process entry, which Node then loads as
 * the main module, and a module a narrow `require` asked for. Where the source
 * gets Node's narrower `require`, the module is recorded, so a CommonJS module
 * it asks for is handed over the same way.
 */
function servesCommonJsFromSource(url) {
    if (!esmEntryUrls.has(url) && !narrowRequestedUrls.has(url))
        return false;
    if (!RuntimeLoaderCapabilities_1.RuntimeLoaderCapabilities.hookedCommonJsImportKeepsRequire())
        narrowRequireUrls.add(url);
    return true;
}
/** Scan both facade lanes from source paths using their actual require policy. */
function runtimeCommonJsExportNames(filename, source) {
    return (0, commonJsExportNames_1.commonJsExportNames)(source, filename, (target) => isTypeScriptSource(target)
        ? readCommonJsExportMetadata(target)
        : readFileOrNull(target), (parent, specifier) => {
        // A barrel resolves every edge from one parent.
        if (scanParent?.file !== parent)
            scanParent = { file: parent, resolve: (0, node_module_1.createRequire)(parent).resolve };
        return resolveCommonJsRequest(scanParent.resolve, specifier, undefined, parent);
    });
}
/** The resolver of the module whose re-export edges were last followed. */
let scanParent;
/**
 * Whether a hook context carries `condition`. The conditions arrive as an array
 * on some releases and as a set on others.
 */
function hasCondition(context, condition) {
    for (const entry of context.conditions ?? [])
        if (entry === condition)
            return true;
    return false;
}
/**
 * Identify only the direct evaluator's generated CommonJS output sibling. The
 * parent supplies an absolute output under a canonical private directory; URL
 * conversion and native path resolution preserve that exact spelling. No
 * directory-wide exclusion or user preload/descriptor path is selected. This
 * comparison performs no filesystem read and retains no additional state.
 */
function isDescriptorEvaluatorBootstrap(value) {
    if (process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD !== "1")
        return false;
    const out = process.env.TTSC_PLUGIN_DESCRIPTOR_OUT;
    return (out !== undefined &&
        node_path_1.default.isAbsolute(out) &&
        runtimeFilePath(value) === node_path_1.default.resolve(`${out}.cjs`));
}
/**
 * Whether `real`, a module's physical path, is the TypeScript main module named
 * on Node's argv. The entry's own physical path is resolved once per argv
 * spelling: every module load asks this, and resolving both sides each time
 * cost two native resolutions per module (samchon/ttsc#1852).
 */
function isProcessEntry(real) {
    const entry = process.argv[1];
    if (entry === undefined || !isTypeScriptSource(entry))
        return false;
    if (processEntry?.spelling !== entry)
        processEntry = { spelling: entry, physical: (0, realPath_1.realPath)(node_path_1.default.resolve(entry)) };
    return processEntry.physical === real;
}
let processEntry;
/**
 * Read one owning config while its discovered chain stays unchanged.
 *
 * A preliminary read discovers `extends`; an accepted read is bracketed by
 * equal fingerprints over that exact chain. If churn never settles, ttsx can
 * still execute the last project but reports every observed config as unstable,
 * preventing a later snapshot from certifying the torn result.
 */
function readPluginDescriptorProjectConfig(tsconfig) {
    const { readProjectConfig: readConfig } = runtimeBuildPath();
    const read = () => readConfig({ cwd: node_path_1.default.dirname(tsconfig), tsconfig });
    if (process.env.TTSC_PLUGIN_DESCRIPTOR_INPUTS_ACTIVE !== "1")
        return read();
    const observed = new Set([node_path_1.default.resolve(tsconfig)]);
    let project;
    try {
        project = read();
    }
    catch (error) {
        recordPluginDescriptorProjectInputs(observed, true);
        throw error;
    }
    if (!project.configInputsComplete)
        PluginDescriptorInputObservation_1.PluginDescriptorInputObservation.invalidate();
    let inputs = normalizedProjectConfigPaths(project, tsconfig);
    for (let attempt = 0; attempt < 3; attempt += 1) {
        for (const input of inputs)
            observed.add(input);
        const before = pluginDescriptorInputHashes(inputs);
        const beforeRealpaths = pluginDescriptorInputRealpaths(inputs);
        const beforeSignatures = HostInputMetadataSignatures_1.HostInputMetadataSignatures.observeAll(inputs);
        let candidate;
        try {
            candidate = read();
        }
        catch (error) {
            recordPluginDescriptorProjectInputs(observed, true);
            throw error;
        }
        if (!candidate.configInputsComplete)
            PluginDescriptorInputObservation_1.PluginDescriptorInputObservation.invalidate();
        const candidateInputs = normalizedProjectConfigPaths(candidate, tsconfig);
        for (const input of candidateInputs)
            observed.add(input);
        const after = pluginDescriptorInputHashes(candidateInputs);
        const afterRealpaths = pluginDescriptorInputRealpaths(candidateInputs);
        const afterSignatures = HostInputMetadataSignatures_1.HostInputMetadataSignatures.observeAll(candidateInputs);
        if (equalPluginDescriptorInputLists(inputs, candidateInputs) &&
            equalPluginDescriptorInputHashes(before, after) &&
            equalPluginDescriptorInputHashes(beforeRealpaths, afterRealpaths) &&
            beforeSignatures !== undefined &&
            afterSignatures !== undefined &&
            equalPluginDescriptorInputHashes(beforeSignatures, afterSignatures)) {
            for (const input of candidateInputs) {
                recordPluginDescriptorInput({
                    hash: after[input],
                    realpath: afterRealpaths[input],
                    resolved: input,
                    signature: afterSignatures[input],
                });
            }
            return candidate;
        }
        project = candidate;
        inputs = candidateInputs;
    }
    recordPluginDescriptorProjectInputs(observed, true);
    return project;
}
function normalizedProjectConfigPaths(project, requestedConfig) {
    return [
        ...new Set([
            requestedConfig,
            ...project.configPaths,
            ...(project.configInputs ?? []),
        ].map((file) => node_path_1.default.resolve(file))),
    ].sort();
}
function pluginDescriptorInputHashes(inputs) {
    return Object.fromEntries(inputs.map((input) => [input, pluginDescriptorInputHash(input)]));
}
function pluginDescriptorInputRealpaths(inputs) {
    return Object.fromEntries(inputs.map((input) => [input, pluginDescriptorInputRealpath(input)]));
}
function equalPluginDescriptorInputLists(first, second) {
    return (first.length === second.length &&
        first.every((input, index) => input === second[index]));
}
function equalPluginDescriptorInputHashes(first, second) {
    return (Object.keys(first).length === Object.keys(second).length &&
        Object.entries(first).every(([input, hash]) => second[input] === hash));
}
function recordPluginDescriptorProjectInputs(inputs, unstable = false) {
    for (const input of inputs) {
        const resolved = node_path_1.default.resolve(input);
        recordPluginDescriptorInput({
            resolved,
            ...(unstable ? { unstable: true } : {}),
        });
    }
}
/**
 * Resolve the JavaScript to run for a TypeScript source file. Shared by the ESM
 * `load` hook and the CommonJS `require` handler.
 *
 * A file runs only from JavaScript a build provably compiled from that very
 * file, never from another file's output that shares its name. The lanes, in
 * order:
 *
 * 1. A checked entry build that compiled it and can supply its project policy.
 * 2. At a JavaScript-to-TypeScript boundary under `ttsc/register`, a newly
 *    prepared checked root.
 * 3. The build of its nearest `tsconfig.json`, when that build compiled it, or
 *    else the file compiled alone through that project's options — see
 *    {@link serveProjectEmit}.
 * 4. An isolated emit, when no tsconfig owns it at all.
 */
function resolveServedSource(filename, url = (0, node_url_1.pathToFileURL)(filename).href, prepareAsEntry = false, real = (0, realPath_1.realPath)(filename)) {
    let served = serveInlinedEntryEmit(real, prepareAsEntry);
    if (served !== null) {
        return served;
    }
    // Only the public preload can prepare a newly discovered root; direct ttsx
    // prepared its one entry before the child started.
    const prepareEntry = prepareAsEntry ? prepareRuntimeEntry : undefined;
    if (prepareEntry !== undefined) {
        runtimeServePath().RuntimeManifestRegistry.registerManifest(prepareEntry(real));
        served = serveInlinedEntryEmit(real, true);
        if (served === null) {
            throw new Error(`ttsx: prepared entry emit not found for ${filename}`);
        }
        return served;
    }
    // A barrel's export-name scan read this output moments ago; its load takes
    // that reading over instead of reading the output a second time.
    const scanned = scannedProjectSource?.file === real
        ? scannedProjectSource.output
        : undefined;
    if (scanned !== undefined)
        scannedProjectSource = undefined;
    const built = scanned ?? serveProjectEmit(real);
    if (built !== null) {
        return withInlineSourceMap(built);
    }
    return {
        moduleOptions: null,
        sourceFile: filename,
        source: transformOrphanSource(filename, url),
    };
}
/**
 * Inline a served emit's external source map into its text and absolutize the
 * map's `sources`, so the JavaScript executed under the `.ts` source URL stays
 * self-describing after the per-run emit directory is deleted. Applied to both
 * the entry lane (`serveEntryEmit`) and the dependency lane
 * (`serveBuiltDependency`); the orphan lane inlines its own map before
 * caching.
 */
function withInlineSourceMap(served) {
    // Every runtime emit lane forces a compiler source map, so the last line of
    // each served output is the compiler's own directive.
    const source = (0, inlineServedSourceMap_1.inlineServedSourceMap)(served.source, served.emittedFile, served.sourceFile, served.readOutput, true);
    return source === served.source ? served : { ...served, source };
}
/**
 * Transform a TypeScript source file that no tsconfig owns (a published or
 * vendored package that ships raw `.ts`/`.cts`/`.mts` straight under
 * `node_modules`), choosing the lowering by the format the file resolves to.
 *
 * Both module formats need the compiler: Node's type stripping neither lowers
 * standard decorators nor rewrites ESM exports for CommonJS. Use the existing
 * single-file emit with the file's own module format and a standard target.
 * Retain stripping as recovery when no compiler emit is available.
 */
function transformOrphanSource(filename, url) {
    const format = runtimeBuildPath().RuntimeModuleFormat.moduleFormat(filename, null) ===
        "commonjs"
        ? "commonjs"
        : "module";
    const lowered = emitOrphanSource(filename, format);
    if (lowered !== null) {
        return lowered;
    }
    return (0, node_module_1.stripTypeScriptTypes)(node_fs_1.default.readFileSync(filename, "utf8"), {
        mode: "transform",
        sourceUrl: url,
    });
}
/**
 * Lower a single source file to its runtime module format. Emit-only, no
 * diagnostic gate (the entry project's up-front check is the type gate),
 * matching `buildDependency`. Returns `null` when tsgo is unavailable or
 * produced no output, so the caller can fall back to the in-process strip.
 */
function emitOrphanSource(filename, format) {
    const { RuntimeIsolatedEmit, createProjectTempDirectory, recordCacheFileUse, resolveTsgo, spawnNative, } = runtimeBuildPath();
    let tsgo;
    try {
        tsgo = resolveTsgo({ cwd: node_path_1.default.dirname(filename) }).binary;
    }
    catch {
        return null;
    }
    // Content-hash cache: an orphan's tsgo single-file emit is lowered
    // once and reused by every other process in the run, and across runs. Without
    // it a program that fans out into many processes (the automated test corpus
    // imports the same vendored `.ts` deps from thousands of generated files) would
    // re-spawn tsgo per file per process and crawl.
    const cache = orphanCacheFile(filename, tsgo, format);
    if (cache !== null) {
        const hit = readFileOrNull(cache.file);
        if (hit !== null) {
            recordCacheFileUse(cache.file);
            return hit;
        }
    }
    const outDir = createProjectTempDirectory("ttsx-orphan-", isolatedEmitScratchOwner());
    try {
        spawnNative(tsgo, RuntimeIsolatedEmit.compilerArgs(filename, outDir, format, "execution"), 
        // The emit names its input by absolute path and reads no config, so it
        // runs from its own output directory rather than from a dependency's,
        // which below `node_modules` can pass Windows' MAX_PATH for a working
        // directory.
        { cwd: outDir, encoding: "utf8", projectless: true });
        const emitted = isolatedEmitOf(filename, outDir);
        const source = emitted === null ? null : readFileOrNull(emitted);
        const lowered = source === null
            ? null
            : (0, inlineServedSourceMap_1.inlineServedSourceMap)(source, emitted, filename);
        // The key names the bytes read for it and the compiler it was taken under,
        // and the emit read the file and ran the compiler again. Only a source that
        // held still across both reads, lowered by a compiler that is still the
        // keyed one, is what the key names; otherwise the lowering serves this run
        // and is not recorded.
        if (lowered !== null && cache !== null) {
            const sourceHeld = orphanSourceHeld(filename, cache);
            const currentCompiler = sourceHeld ? compilerIdentity(tsgo) : undefined;
            if (sourceHeld && currentCompiler === cache.compiler)
                writeOrphanCache(cache.file, lowered);
            E2ETrace_1.E2ETrace.runtimePreparation("", filename, format, "orphan-cache-admission", {
                moduleOptions: null,
                emittedFile: emitted ?? undefined,
                orphanCache: {
                    file: cache.file,
                    sourceHeld,
                    expectedCompiler: cache.compiler,
                    currentCompiler,
                },
            });
        }
        else {
            E2ETrace_1.E2ETrace.runtimePreparation("", filename, format, "orphan-cache-unavailable", {
                moduleOptions: null,
                emittedFile: emitted ?? undefined,
                orphanCache: {
                    lowered: lowered !== null,
                    cacheKeyAvailable: cache !== null,
                },
            });
        }
        return lowered;
    }
    catch (error) {
        if (error instanceof RuntimeEmitOwnershipError)
            throw error;
        return null;
    }
    finally {
        node_fs_1.default.rmSync(outDir, { force: true, recursive: true });
    }
}
/**
 * Read actual owned output for CommonJS export-name discovery, falling back to
 * isolated emission only when no project emitted this source. Project
 * transforms and const-enum settings decide which names exist at runtime. An
 * ESM emit is lowered as JavaScript solely to scan its CommonJS names.
 *
 * This intentionally does not read or write the runtime orphan cache. Name
 * discovery may inspect a source dependency without executing it, so sharing
 * that output with the runtime fallback would let a speculative scan affect a
 * later load path.
 *
 * `real` is the target's physical path, which the name scan resolved when it
 * followed the edge.
 */
function readCommonJsExportMetadata(real) {
    const { RuntimeIsolatedEmit, RuntimeModuleFormat, createProjectTempDirectory, resolveTsgo, spawnNative, } = runtimeBuildPath();
    const cached = commonJsNameScanMetadata.get(real);
    if (cached !== undefined) {
        return cached;
    }
    const remember = (source) => {
        // Copy the names and specifiers so a lexer substring cannot retain the emit.
        const metadata = source === null ? null : structuredClone((0, parseCommonJsExports_1.parseCommonJsExports)(source));
        commonJsNameScanMetadata.set(real, metadata);
        return metadata;
    };
    // The owned lanes can fail loudly: a root the program reaches outside every
    // checked build stops the run when its check fails. A name scan only looks
    // ahead of that load, so it falls back to the isolated emit and leaves the
    // load itself to report the failure where it happens.
    let served;
    try {
        served = serveEntryEmit(real);
        if (served === null) {
            served = serveProjectEmit(real);
            scannedProjectSource =
                served !== null && served.source.length <= 128 * 1024
                    ? { file: real, output: served }
                    : undefined;
        }
    }
    catch {
        served = null;
    }
    if (served !== null &&
        RuntimeModuleFormat.moduleFormat(real, served.moduleOptions) === "commonjs") {
        return remember(served.source);
    }
    let tsgo;
    try {
        tsgo = resolveTsgo({ cwd: node_path_1.default.dirname(real) }).binary;
    }
    catch {
        return remember(null);
    }
    const outDir = createProjectTempDirectory("ttsx-export-scan-", isolatedEmitScratchOwner());
    try {
        // Compile the owned JavaScript, not the original TypeScript whose project
        // may already have erased or transformed declarations. No source executes.
        const input = served === null ? real : node_path_1.default.join(outDir, "source.cts");
        if (served !== null)
            node_fs_1.default.writeFileSync(input, served.source);
        spawnNative(tsgo, RuntimeIsolatedEmit.compilerArgs(input, outDir, "commonjs", "export-scan"), { cwd: outDir, encoding: "utf8", projectless: true });
        const emitted = isolatedEmitOf(input, outDir);
        return remember(emitted === null ? null : readFileOrNull(emitted));
    }
    catch (error) {
        if (error instanceof RuntimeEmitOwnershipError)
            throw error;
        return remember(null);
    }
    finally {
        node_fs_1.default.rmSync(outDir, { force: true, recursive: true });
    }
}
/**
 * The project of the run's checked entry. Isolated emit scratch stays outside
 * it, and its record store supplies the private parent when no system temporary
 * directory qualifies. A runtime without a readable manifest has none, and its
 * scratch keeps the projectless placement.
 */
function isolatedEmitScratchOwner() {
    try {
        return runtimeBuildPath().RuntimeManifestRegistry.runtimeManifests()[0]
            ?.projectRoot;
    }
    catch {
        return undefined;
    }
}
/**
 * Cache root for lowered orphan sources.
 *
 * A run prepared by ttsx or `ttsc/register` names it in its manifest, under the
 * run's resolved cache root (`--cache-dir`, `TTSC_CACHE_DIR`, or the default
 * project-local root), where it outlives the run and is collected and cleaned
 * with the rest of that root. A runtime without a manifest has no cache root to
 * name, so its lowerings go where its dependency builds go
 * (`dependencyCacheRoot`), which is removed with the evaluation or the process
 * that made them.
 */
function orphanCacheRoot(filename) {
    const { RuntimeManifestRegistry, dependencyCacheRoot } = runtimeBuildPath();
    const owner = RuntimeManifestRegistry.runtimeManifests().find((candidate) => typeof candidate.orphanCacheDir === "string" &&
        candidate.orphanCacheDir.length !== 0);
    return owner !== undefined
        ? owner.orphanCacheDir
        : node_path_1.default.join(dependencyCacheRoot(process.env, node_path_1.default.dirname(filename)), "orphan");
}
/**
 * Content-proven identity of the compiler executable. Unreadable or unstable
 * executable bytes produce a new nonce, so no previous generation can answer
 * for an executable whose identity could not be established.
 *
 * Read afresh at every use, never remembered by path: a long-lived process can
 * lower orphans before and after the compiler at that path is replaced, and an
 * entry lowered by the new one must not be recorded under the old one's key for
 * a later process to adopt. A fresh use proves an unchanged compiler from the
 * run's plugin cache records (`runtimeRecordStore`), which observe its metadata
 * again each time.
 */
function compilerIdentity(binary) {
    return (runtimeBuildPath().runtimeExecutableIdentity(binary, runtimeRecordStore()) ?? node_crypto_1.default.randomUUID());
}
/**
 * The record store of this run's plugin cache root, or `undefined` without one.
 *
 * WARNING (#1726): every ttsx process and every descriptor evaluation streamed
 * the whole compiler executable (24.5 MB) to key its orphan and dependency
 * builds, although the bytes had not changed since the last process. The root
 * is the one a descriptor evaluator's parent load selected
 * (`TTSC_PLUGIN_RECORD_ROOT`), or the cache root of this run's manifest; a
 * process with neither streams as before and never selects a root itself.
 */
function runtimeRecordStore() {
    const { PluginContentIdentities, RuntimeManifestRegistry, SidecarEnvironment, } = runtimeBuildPath();
    const descriptorRoot = process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD === "1"
        ? SidecarEnvironment.read(process.env, "TTSC_PLUGIN_RECORD_ROOT")
        : undefined;
    const owner = RuntimeManifestRegistry.runtimeManifests().find((candidate) => typeof candidate.orphanCacheDir === "string" &&
        candidate.orphanCacheDir.length !== 0);
    const root = descriptorRoot !== undefined && node_path_1.default.isAbsolute(descriptorRoot)
        ? descriptorRoot
        : owner === undefined
            ? undefined
            : node_path_1.default.dirname(owner.orphanCacheDir);
    if (root === undefined)
        return undefined;
    // One store per root serves the process: its references only grow older,
    // which can make fewer stamps separable but never more, and each identity
    // still observes the compiler's metadata afresh.
    if (runtimeStore?.root !== root)
        runtimeStore = {
            root,
            store: PluginContentIdentities.open({
                projectRoot: root,
                cacheDir: root,
                env: process.env,
            }),
        };
    return runtimeStore.store;
}
let runtimeStore;
/** The version of this ttsc package, which owns the orphan post-processing. */
function ownPackageVersion() {
    if (ownPackageVersionCache === undefined) {
        try {
            const manifest = ConfigJsonText_1.ConfigJsonText.parse(node_fs_1.default.readFileSync(node_path_1.default.resolve(__dirname, "..", "..", "..", "..", "package.json"), "utf8"));
            ownPackageVersionCache =
                typeof manifest.version === "string" ? manifest.version : "unknown";
        }
        catch {
            ownPackageVersionCache = "unknown";
        }
    }
    return ownPackageVersionCache;
}
let ownPackageVersionCache;
/**
 * Content-addressed cache path for isolated orphan lowering, or `null` when the
 * source cannot be read or private cache storage is unavailable.
 *
 * The cache outlives the run in its cache root, so a hit has to prove the
 * current inputs would produce the cached text. The key holds everything that
 * decides it: the source's bytes and path (the inlined map names the path), the
 * module format, the emit arguments, the compiler that lowers it, and the ttsc
 * that post-processes it. The compiler is keyed by what it is, not where it is:
 * a flat `node_modules` upgrade replaces the binary at the same path, and a key
 * of the path alone kept serving the old compiler's output.
 *
 * The source is read here, and the emit reads it again. The answer carries the
 * bytes and the file's metadata before they were read, so `orphanSourceHeld`
 * can prove the emit read the same source.
 */
function orphanCacheFile(filename, tsgo, format) {
    const signature = orphanSourceSignature(filename);
    if (signature === undefined)
        return null;
    let source;
    try {
        source = node_fs_1.default.readFileSync(filename);
    }
    catch {
        return null;
    }
    let cacheRoot;
    try {
        cacheRoot = orphanCacheRoot(filename);
    }
    catch {
        // Orphans can still emit in qualified system temp when the process has
        // no manifest and its dependency cache cannot be acquired.
        return null;
    }
    const compiler = compilerIdentity(tsgo);
    const key = node_crypto_1.default
        .createHash("sha256")
        .update(compiler)
        .update(`\0ttsc@${ownPackageVersion()}`)
        // The emit policy decides the lowering, so it is part of the key: a cache
        // filled under an earlier policy must not answer for the current one.
        .update(`\0${runtimeBuildPath().RuntimeIsolatedEmit.policyKey()}`)
        .update("\0isolated-source-map-v1\0")
        .update(filename)
        .update("\0" + format)
        .update("\0")
        .update(source)
        .digest("hex")
        .slice(0, 32);
    return {
        compiler,
        file: node_path_1.default.join(cacheRoot, `${key}.js`),
        signature,
        source,
    };
}
/**
 * Whether an orphan source held still from the read that keyed its cache entry
 * through the emit that lowered it: the same bytes, and the same metadata,
 * whose change time moves with every write even when the bytes return to what
 * they were.
 */
function orphanSourceHeld(filename, cache) {
    if (orphanSourceSignature(filename) !== cache.signature)
        return false;
    try {
        return node_fs_1.default.readFileSync(filename).equals(cache.source);
    }
    catch {
        return false;
    }
}
/** The metadata identity of an orphan source, or `undefined` when unreadable. */
function orphanSourceSignature(filename) {
    try {
        const stat = node_fs_1.default.statSync(filename, { bigint: true });
        return [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(":");
    }
    catch {
        return undefined;
    }
}
/**
 * Write the lowered source to its cache path atomically (temp + rename), so a
 * concurrent reader never sees a half-written file. Best-effort: a failure just
 * means the next process re-lowers.
 */
function writeOrphanCache(cacheFile, lowered) {
    const tmp = `${cacheFile}.${process.pid}.${node_crypto_1.default.randomUUID()}.tmp`;
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(cacheFile), { recursive: true });
        node_fs_1.default.writeFileSync(tmp, lowered);
        node_fs_1.default.renameSync(tmp, cacheFile);
    }
    catch (error) {
        E2ETrace_1.E2ETrace.runtimePreparation("", cacheFile, "unconsumed", "orphan-cache-write-failed", {
            moduleOptions: null,
            orphanCache: { file: cacheFile, error: String(error) },
        });
        // ignore — caching is an optimization, correctness does not depend on it
    }
    finally {
        try {
            node_fs_1.default.rmSync(tmp, { force: true });
        }
        catch {
            // Cache admission remains optional when the filesystem denies cleanup.
        }
    }
}
/**
 * The JavaScript an isolated single-file emit wrote for `input`, or `null`.
 *
 * Both callers pass exactly one positional source with ignoreConfig, noResolve
 * and isolatedModules to a compiler without plugin injection. Their freshly
 * acquired private directory contains no earlier JavaScript. The actual
 * completed output population therefore belongs to that source, independently
 * of filename or extension priority. A declaration-only input may emit none;
 * multiple executable outputs contradict this protocol and are an error.
 */
function isolatedEmitOf(input, outDir) {
    const outputs = runtimeBuildPath().EmitOwnershipIndex.listOutputs(outDir);
    if (outputs.length === 0)
        return null;
    if (outputs.length !== 1) {
        throw new RuntimeEmitOwnershipError(`ttsx: isolated emit of ${input} produced ${outputs.length} executable outputs; single-input ownership cannot be established`);
    }
    return node_path_1.default.resolve(outDir, outputs[0]);
}
/** A violated single-input emit authority cannot use the type-strip fallback. */
class RuntimeEmitOwnershipError extends Error {
}
/**
 * Serve the JavaScript a checked entry build emitted from `real`, or `null`
 * when no such build compiled it.
 *
 * The answer comes from the builds' ownership indexes, never from a shared
 * name. Once a build is proven to own the file its output must be there, so an
 * unreadable one is an error naming both files rather than a reason to try the
 * next lane and run something else.
 */
function serveEntryEmit(real) {
    const owner = findServedEntryEmit(real);
    return owner === null ? null : entryEmitSource(owner, real);
}
/**
 * The entry's compiler may emit an imported workspace source under the wrong
 * project.
 */
function findServedEntryEmit(real) {
    const { RuntimeManifestRegistry, RuntimeProjectOwnership } = runtimeServePath();
    return RuntimeManifestRegistry.findEntryEmit(real, (manifest) => manifest.tsconfig === undefined ||
        process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD === "1" ||
        !RuntimeProjectOwnership.hasWorkspaceDependencyConfig(real, manifest.tsconfig));
}
/**
 * {@link serveEntryEmit} with the emit's source map inlined, as a module load
 * serves it. A checked entry build's emit is immutable for the run, so an entry
 * load, which Node 22.15 repeats for the process entry, reads and source-maps
 * each emitted file once (`RuntimeEntrySources`, samchon/ttsc#1749). Other
 * modules are not remembered: Node keeps each loaded module, and holding every
 * served text beside it would retain the whole program's emit.
 */
function serveInlinedEntryEmit(real, entry) {
    const { RuntimeEntrySources } = runtimeServePath();
    const owner = findServedEntryEmit(real);
    if (owner === null) {
        return null;
    }
    servedBuilds.delete(real);
    const prepare = () => withInlineSourceMap(entryEmitSource(owner, real));
    return entry
        ? RuntimeEntrySources.serve(owner.manifest, owner.emittedFile, prepare)
        : prepare();
}
function entryEmitSource(owner, real) {
    return {
        emittedFile: owner.emittedFile,
        moduleOptions: owner.manifest.moduleOptions ?? {},
        source: readOwnedEmit(owner.emittedFile, real, owner.readFile),
        readOutput: owner.readFile,
        sourceFile: real,
    };
}
/**
 * Serve `real` through the project that owns it, or `null` when no tsconfig
 * owns it. An empty project emit can leave this file outside its root set;
 * other project or root failures retain their original diagnostic instead of
 * silently discarding the project's compiler and plugin policy.
 *
 * The project is built once per run, honouring its own tsconfig (transform
 * plugins included), so a source-shipping package that needs a transform
 * behaves correctly at runtime. That build serves the file when it compiled it.
 * When it did not — the file sits outside the project's `include` or `files` —
 * the file is a root no build covered, and it is compiled alone through the
 * same project's options rather than handed another file's output or stripped
 * of them.
 *
 * Whether that root is type-checked follows who wrote it. A file of the user's
 * own tree is checked, the same gate `ttsc/register` applies to every root it
 * prepares, so a type error stops the run before the file executes. A file
 * inside an installed package is emit-only, like every other file of that
 * package the project build already serves.
 */
function serveProjectEmit(real) {
    const { OwnedProjectSource } = runtimeBuildPath();
    const operations = {
        owningTsconfig,
        ensureProjectBuilt,
        isEmptyProjectEmitError: (error) => error instanceof EmptyProjectEmitError,
        serve: serveBuiltDependency,
        ensureRootBuilt,
    };
    if (!process.env.TTSC_E2E_TRACE)
        return OwnedProjectSource.serve(real, operations);
    let selectedTsconfig;
    let buildScope;
    const served = OwnedProjectSource.serve(real, {
        ...operations,
        owningTsconfig(source) {
            const selected = owningTsconfig(source);
            selectedTsconfig = selected ?? undefined;
            return selected;
        },
        ensureProjectBuilt(config) {
            buildScope = "project";
            return ensureProjectBuilt(config);
        },
        ensureRootBuilt(config, source) {
            buildScope = "single-root";
            return ensureRootBuilt(config, source);
        },
    });
    return served === null ? null : { ...served, selectedTsconfig, buildScope };
}
function serveBuiltDependency(built, real) {
    const guard = dependencyEmitGuards.get(built);
    if (!canUseDependencyEmit(built, guard))
        return null;
    const read = (file) => {
        if (guard !== undefined) {
            const physical = built.bundledOutputs === true
                ? node_path_1.default.join(built.emitDir, runtimeBuildPath().RuntimeEmitBundle.filename)
                : file;
            try {
                if (!canUseDependencyEmit(built, guard, node_path_1.default.dirname(physical)) ||
                    !node_fs_1.default.lstatSync(physical).isFile())
                    return null;
            }
            catch {
                return null;
            }
        }
        return builtProjectIndex(built).readOutput(file);
    };
    const emitted = builtProjectIndex(built).findPhysical(real);
    if (emitted === null) {
        return null;
    }
    servedBuilds.set(real, built);
    return {
        emittedFile: emitted,
        moduleOptions: built.moduleOptions,
        source: readOwnedEmit(emitted, real, read),
        readOutput: read,
        sourceFile: real,
    };
}
/**
 * The dependency or root build that served each source this process loaded, by
 * its physical path, so a relative import inside it resolves to what that build
 * compiled ({@link compiledSourceOf}).
 */
const servedBuilds = new Map();
/**
 * The TypeScript source a relative import of a served module names, where
 * Node's resolver chose a JavaScript file beside it (samchon/ttsc#1860).
 *
 * The compiler resolves `./value`, and `./value.js`, to `value.ts` before
 * `value.js`, so the emit of the importing module was checked and compiled
 * against `value.ts`. Node knows no TypeScript extension and finds the stale
 * `value.js` that a build or a tool left in the source tree, and the program
 * that ran was not the program that was checked. When the build that served the
 * importing module also compiled a same-stem TypeScript source, in the
 * compiler's own extension order, that source is the module the import names. A
 * JavaScript file no build compiled a source beside keeps Node's answer.
 *
 * @param specifier The import's own specifier; only relative ones apply.
 * @param parentURL The importing module.
 * @param resolvedURL What Node's resolver selected.
 * @returns The source's URL, or undefined to keep Node's answer.
 */
function compiledSourceOf(specifier, parentURL, resolvedURL) {
    if (!isRelativeSpecifier(specifier) ||
        parentURL === undefined ||
        !parentURL.startsWith("file:") ||
        !resolvedURL.startsWith("file:"))
        return undefined;
    const parent = (0, node_url_1.fileURLToPath)(parentURL);
    if (!isTypeScriptSource(parent))
        return undefined;
    const suffixStart = resolvedURL.search(/[?#]/);
    const suffix = suffixStart === -1 ? "" : resolvedURL.slice(suffixStart);
    const resolved = (0, node_url_1.fileURLToPath)(suffixStart === -1 ? resolvedURL : resolvedURL.slice(0, suffixStart));
    const candidates = typescriptSourcesForJavaScriptSpecifier(resolved);
    if (candidates.length === 0)
        return undefined;
    let compiledBy;
    try {
        const parentReal = (0, modulePhysicalPath_1.modulePhysicalPath)(parent);
        const built = servedBuilds.get(parentReal);
        if (built !== undefined) {
            const index = builtProjectIndex(built);
            compiledBy = (source) => index.findPhysical(source) !== null;
        }
        else
            compiledBy = findServedEntryEmit(parentReal)?.containsSource;
    }
    catch {
        return undefined;
    }
    if (compiledBy === undefined)
        return undefined;
    for (const candidate of candidates) {
        if (!RuntimeFilesystem_1.RuntimeFilesystem.isFile(candidate))
            continue;
        try {
            if (compiledBy((0, modulePhysicalPath_1.modulePhysicalPath)(candidate)))
                return (0, node_url_1.pathToFileURL)(candidate).href + suffix;
        }
        catch {
            return undefined;
        }
    }
    return undefined;
}
/** The ownership index of one dependency or root build, created on first use. */
function builtProjectIndex(built) {
    let index = builtProjectIndexes.get(built);
    if (index === undefined) {
        const { EmitOwnershipIndex } = runtimeBuildPath();
        index = new EmitOwnershipIndex({
            emitDir: built.emitDir,
            bundledOutputs: built.bundledOutputs,
            outputs: built.outputs,
            emittedSources: built.emittedSources,
            emittedSourceProofFailures: built.emittedSourceProofFailures,
            rootDir: built.rootDir,
        });
        builtProjectIndexes.set(built, index);
    }
    return index;
}
const builtProjectIndexes = new WeakMap();
/** Read an output a build is proven to have emitted from `source`. */
function readOwnedEmit(emittedFile, source, read = readFileOrNull) {
    const text = read(emittedFile);
    if (text === null) {
        throw new Error(`ttsx: the JavaScript emitted for ${source} is missing: ${emittedFile}`);
    }
    return text;
}
/**
 * Compile one root its owning project's file set does not contain, once per run
 * for each content of the root, and share the result across every process of
 * the run exactly like a project build. A failed check publishes nothing, so
 * every process that reaches the root reports the same diagnostics instead of
 * reusing a build.
 *
 * The root's own bytes are part of the key. A root is often a file the program
 * wrote itself, and one that rewrites it and loads it again, in this process or
 * another, must get the new code rather than the build of the old.
 */
function ensureRootBuilt(tsconfig, source) {
    const { DependencyBuildAdmission, readDependencyCache } = runtimeBuildPath();
    const identity = `${source}\0${contentDigest(source)}`;
    const paths = dependencyCachePaths(tsconfig, identity);
    const { cacheDir, lockDir, metaPath, root, canChange } = paths;
    const memo = cacheDir;
    const cached = rootBuilds.get(memo, (value) => canUseDependencyEmit(value, canChange));
    if (cached.hit) {
        return cached.value;
    }
    const reuse = readDependencyCache(cacheDir, metaPath, canChange);
    if (reuse !== null) {
        if (canChange !== undefined)
            dependencyEmitGuards.set(reuse, canChange);
        rootBuilds.set(memo, reuse);
        return reuse;
    }
    if (canChange?.(root) === false)
        throw new Error(`ttsx: unsafe system dependency cache: ${root}`);
    node_fs_1.default.mkdirSync(root, { recursive: true });
    let built;
    try {
        built = DependencyBuildAdmission.run(cacheDir, metaPath, lockDir, () => buildRoot(tsconfig, source, paths), undefined, canChange);
    }
    catch (error) {
        // The same content fails the same way, so a second reach of this root in
        // the process (a name scan, then the load) reports without building again.
        rootBuilds.setError(memo, error);
        throw error;
    }
    if (canChange !== undefined)
        dependencyEmitGuards.set(built, canChange);
    rootBuilds.set(memo, built);
    return built;
}
const rootBuilds = new MemoizedProjectBuild_1.MemoizedProjectBuild();
/** SHA-256 of a file's bytes, or of nothing when it cannot be read. */
function contentDigest(file) {
    const hash = node_crypto_1.default.createHash("sha256");
    try {
        hash.update(node_fs_1.default.readFileSync(file));
    }
    catch {
        // The build reports the unreadable file itself; the key only has to exist.
    }
    return hash.digest("hex");
}
/**
 * Compile `source` alone through the options of `tsconfig` into a fresh
 * generation directory, then publish its completion marker. The generation and
 * marker protocol is the project build's, so a reader never sees a partial
 * emit.
 */
function buildRoot(tsconfig, source, paths) {
    const { cacheDir, metaPath, compilerProof, plugins, canChange } = paths;
    const { DependencyBuildGeneration, EmitOwnershipIndex, RuntimeEmitProvenance, buildSingleRootProject, projectModuleOptions, } = runtimeBuildPath();
    // Read through the descriptor-input recorder, so a plugin descriptor that
    // reaches this root reports the config chain it was compiled under.
    const project = readPluginDescriptorProjectConfig(tsconfig);
    const generation = DependencyBuildGeneration.newDependencyGeneration();
    const emitDir = DependencyBuildGeneration.dependencyGenerationDir(cacheDir, generation);
    if (canChange === undefined)
        node_fs_1.default.rmSync(emitDir, { force: true, recursive: true });
    else {
        if (!canChange(emitDir))
            throw new Error(`ttsx: unsafe system dependency output: ${emitDir}`);
        node_fs_1.default.mkdirSync(cacheDir, { recursive: true });
        node_fs_1.default.mkdirSync(emitDir);
    }
    try {
        const built = buildSingleRootProject({
            checked: rootIsChecked(source),
            emitDir,
            key: `${process.pid}-${generation}`,
            options: {
                plugins,
                cacheDir: dependencyCompilerCache(project.root, cacheDir),
            },
            projectRoot: project.root,
            role: "root",
            source,
            tsconfig,
        });
        const emittedProjectMarkers = canChange === undefined
            ? undefined
            : RuntimeProjectMarker_1.RuntimeProjectMarker.capture(emitDir, built.emittedSources ?? {});
        if (!runtimeBuildPath().readDependencyCache.canUseEmit(emitDir, emitDir, built.emittedSources ?? {}, canChange, emittedProjectMarkers))
            throw new Error(`ttsx: unsafe system dependency output: ${emitDir}`);
        const rootDir = DependencyBuildGeneration.resolvePhysicalPath(built.rootDir);
        const moduleOptions = projectModuleOptions(built.project.compilerOptions);
        const outputs = EmitOwnershipIndex.listOutputs(emitDir);
        const emittedSources = built.emittedSources;
        const emittedSourceProofFailures = built.emittedSourceProofFailures;
        if (!RuntimeEmitProvenance.isRecord(emittedSources)) {
            throw new Error(`ttsx: root build of ${source} did not report authoritative emit provenance`);
        }
        assertCompilerStillCurrent(tsconfig, compilerProof);
        publishDependencyMeta(metaPath, {
            generation,
            moduleOptions,
            outputs,
            rootDir,
            emittedSources,
            emittedProjectMarkers,
            emittedSourceProofFailures,
        });
        return {
            emitDir,
            moduleOptions,
            outputs,
            rootDir,
            emittedSources,
            emittedProjectMarkers,
            emittedSourceProofFailures,
        };
    }
    catch (error) {
        if (canChange?.(emitDir) === false)
            throw error;
        throwAfterFailedArtifactCleanup(error, emitDir, true);
    }
}
/**
 * The plugin policy a project or root compiled at run time inherits: none while
 * a plugin descriptor is being loaded, because its own transform would re-enter
 * plugin loading, and none when the run itself disabled them (`ttsx
 * --no-plugins`).
 */
function runtimePluginPolicy() {
    const { RuntimeManifestRegistry, selectRuntimePluginPolicy } = runtimeBuildPath();
    return selectRuntimePluginPolicy(RuntimeManifestRegistry.runtimeManifests(), process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD === "1");
}
/**
 * Whether a root no build covered is type-checked before it runs.
 *
 * A root of the user's own tree is: it is the user's program. A root inside an
 * installed package is not, as no other file of that package is. Neither is a
 * root reached while a plugin descriptor is being loaded: the descriptor is
 * tooling the compiler runs, evaluated under the consumer's config, whose
 * `types`, `lib`, and strictness were never chosen for it, and it was never
 * type-gated before it ran.
 */
function rootIsChecked(real) {
    return (process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD !== "1" &&
        !runtimeBuildPath().RuntimeProjectOwnership.isInstalledPackageSource(real));
}
/**
 * Build the project that owns a dependency once per run and share the result
 * across every process the program spawns.
 *
 * A program (a benchmark, a worker pool) can fan out into many child processes,
 * each of which inherits the runtime manifest and would otherwise rebuild every
 * dependency from scratch — and worse, several at once into the same directory,
 * corrupting each other. So the build output is content-keyed under the shared
 * per-run cache: a finished build leaves a meta marker that any later process
 * (or a second import in this one) reuses, and concurrent first-builders are
 * serialised by an atomic lock directory.
 *
 * WARNING (samchon/ttsc#1852): the answer is remembered by the config and the
 * plugin policy before anything else is computed. Every module a project owns
 * asks for this build, and deriving the cache address first proved the compiler
 * executable's identity (three metadata requests, a physical resolution, a
 * record read and a use-stamp write) once per served module, a third of a warm
 * start. A process serves one build of a project for its whole life, so a
 * compiler replaced mid-run belongs to the next process.
 */
function ensureProjectBuilt(tsconfig) {
    const selection = `${runtimePluginPolicy() === false ? "plain" : "plugins"}\0${tsconfig}`;
    return selectedProjects.run(selection, () => {
        const built = buildSelectedProject(tsconfig);
        // The launcher or in-process register host starts this project's build
        // early next run. Only a project the program itself reached is noted,
        // not one a prebuild worker built.
        const runDir = process.env.TTSX_RUNTIME_RUN_DIR ??
            runtimeBuildPath()
                .RuntimeManifestRegistry.runtimeManifests()
                .find((entry) => entry.runDir !== undefined)?.runDir;
        if (!prebuilding &&
            runDir !== undefined &&
            node_path_1.default.isAbsolute(runDir) &&
            process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD !== "1")
            noteDependencyProject(runDir, tsconfig);
        return built;
    }, (built) => canUseDependencyEmit(built, dependencyEmitGuards.get(built)));
}
/** Record usage under the managed manifest's current run boundary. */
function noteDependencyProject(runDir, tsconfig) {
    const { RuntimeDependencyPrebuild, RuntimeManifestRegistry, systemRuntimeRunCanChange, } = runtimeBuildPath();
    const managed = RuntimeManifestRegistry.runtimeManifests().find((entry) => entry.systemProjectRoots !== undefined);
    if (managed === undefined) {
        RuntimeDependencyPrebuild.note(runDir, tsconfig);
        return;
    }
    if (managed.depCacheDir !== node_path_1.default.join(runDir, "deps"))
        return;
    const root = node_path_1.default.dirname(node_path_1.default.dirname(runDir));
    const projects = [
        ...managed.systemProjectRoots,
        node_path_1.default.dirname(tsconfig),
        ...runtimeBuildPath().systemTempOutsideProject.invocationRoot(process.cwd()),
    ];
    RuntimeDependencyPrebuild.note(runDir, tsconfig, (directory) => systemRuntimeRunCanChange(directory, root, projects));
}
/** Requalify the memoized managed emit before serving it again. */
const dependencyEmitGuards = new WeakMap();
/** Apply the managed guard to the exact directory selected for an emit read. */
function canUseDependencyEmit(built, guard, directory = built.emitDir) {
    return (guard === undefined ||
        runtimeBuildPath().readDependencyCache.canUseEmit(built.emitDir, directory, built.emittedSources, guard, built.emittedProjectMarkers));
}
/**
 * What this process serves for a config under a plugin policy: its one build,
 * or the failure every later module of the project reports again.
 */
const selectedProjects = new MemoizedProjectBuild_1.MemoizedProjectBuild();
/**
 * Find or make the shared build of `tsconfig` at its content-keyed cache
 * address, once per selection in this process ({@link ensureProjectBuilt}).
 */
function buildSelectedProject(tsconfig) {
    const { DependencyBuildAdmission, readDependencyCache } = runtimeBuildPath();
    const paths = dependencyCachePaths(tsconfig);
    const { cacheDir, lockDir, metaPath, root, canChange } = paths;
    const cached = projectBuilds.get(cacheDir, (value) => canUseDependencyEmit(value, canChange));
    if (cached.hit) {
        return cached.value;
    }
    const reuse = readDependencyCache(cacheDir, metaPath, canChange);
    if (reuse !== null) {
        if (canChange !== undefined)
            dependencyEmitGuards.set(reuse, canChange);
        projectBuilds.set(cacheDir, reuse);
        return reuse;
    }
    if (canChange?.(root) === false)
        throw new Error(`ttsx: unsafe system dependency cache: ${root}`);
    node_fs_1.default.mkdirSync(root, { recursive: true });
    let built;
    try {
        built = DependencyBuildAdmission.run(cacheDir, metaPath, lockDir, () => buildDependency(tsconfig, paths), undefined, canChange);
    }
    catch (error) {
        // Every file the project owns asks for this build before its own root
        // lane, so a build that produced nothing would otherwise run again for
        // each of them. It is built once per process either way, like a success.
        projectBuilds.setError(cacheDir, error);
        throw error;
    }
    if (canChange !== undefined)
        dependencyEmitGuards.set(built, canChange);
    projectBuilds.set(cacheDir, built);
    return built;
}
function dependencyCachePaths(tsconfig, rootSource) {
    const { dependencyCacheKey, dependencyCacheRoot, RuntimeManifestRegistry, projectConsumerRoots, resolveTsgo, runtimeExecutableIdentity, systemRuntimeRunCanChange, systemTempOutsideProject, } = runtimeBuildPath();
    let compilerProof;
    try {
        compilerProof = runtimeExecutableIdentity(resolveTsgo({ cwd: node_path_1.default.dirname(tsconfig) }).binary, runtimeRecordStore());
    }
    catch {
        // An unobservable executable gets a unique, non-reusable generation key.
    }
    const plugins = runtimePluginPolicy();
    const key = dependencyCacheKey(tsconfig, {
        root: rootSource,
        compilerIdentity: compilerProof ?? node_crypto_1.default.randomUUID(),
        plugins,
    });
    const cwd = node_path_1.default.dirname(tsconfig);
    let root = dependencyCacheRoot(process.env, cwd);
    const owner = RuntimeManifestRegistry.runtimeManifests().find((entry) => entry.depCacheDir === root && entry.systemProjectRoots !== undefined);
    let system;
    let canChange;
    let privateFallback;
    let project;
    if (owner !== undefined) {
        const run = node_path_1.default.dirname(root);
        const cache = node_path_1.default.dirname(node_path_1.default.dirname(run));
        project = readPluginDescriptorProjectConfig(tsconfig);
        const projectRoots = [
            ...owner.systemProjectRoots,
            cwd,
            ...systemTempOutsideProject.invocationRoot(process.cwd()),
            ...projectConsumerRoots(project.identity),
        ];
        const guard = (directory) => systemRuntimeRunCanChange(directory, cache, projectRoots);
        const lock = node_path_1.default.join(root, `${key}.lock`);
        if (node_path_1.default.join(run, "deps") === root &&
            guard(node_path_1.default.join(root, key)) &&
            guard(node_path_1.default.join(lock, "current")) &&
            guard(node_path_1.default.join(lock, "retired"))) {
            system = { run, cache };
            canChange = guard;
        }
        else {
            root = dependencyCacheRoot.privateRoot(project.root);
            privateFallback = true;
        }
    }
    return {
        cacheDir: node_path_1.default.join(root, key),
        lockDir: node_path_1.default.join(root, `${key}.lock`),
        metaPath: node_path_1.default.join(root, `${key}.json`),
        compilerProof,
        plugins,
        root,
        canChange,
        system,
        privateFallback,
        project,
    };
}
/**
 * Keep the normal compiler cache when available. A refused default gets storage
 * owned by this runtime dependency build.
 */
function dependencyCompilerCache(projectRoot, runCache) {
    const { SidecarEnvironment, SourceBuildCacheLayout, resolveSourceBuildCachePaths, } = runtimeBuildPath();
    if (SidecarEnvironment.read(process.env, "TTSC_CACHE_DIR"))
        return undefined;
    try {
        resolveSourceBuildCachePaths(projectRoot);
        return undefined;
    }
    catch (error) {
        if (!SourceBuildCacheLayout.refusesDefaultPath(error))
            throw error;
        return node_path_1.default.join(runCache, "compiler");
    }
}
/** A runtime build may publish only under the compiler content that keyed it. */
function assertCompilerStillCurrent(tsconfig, proof) {
    if (proof === undefined)
        return;
    const { resolveTsgo, runtimeExecutableIdentity } = runtimeBuildPath();
    const binary = resolveTsgo({ cwd: node_path_1.default.dirname(tsconfig) }).binary;
    const current = runtimeExecutableIdentity(binary, runtimeRecordStore());
    if (current !== proof) {
        E2ETrace_1.E2ETrace.capabilityResolution("runtime-compiler-publication-refused", {
            tsconfig,
            binary,
            expectedCompiler: proof,
            currentCompiler: current,
        });
        throw new Error(`ttsx: compiler changed while building ${tsconfig}; the runtime generation was not published`);
    }
}
/**
 * Compile a dependency project into a fresh generation directory and publish
 * its completion marker atomically.
 *
 * Under cooperative cache ownership and noncolliding generation ids, emit lands
 * in a fresh `<cacheDir>/gen-<generation>` rather than replacing a reader's
 * generation in place. Emit presence and provenance are checked before
 * temp-and-rename publication. Failure attempts to remove the partial
 * directory; refused cleanup can leave it behind without publishing a
 * successful marker.
 */
function buildDependency(tsconfig, paths) {
    const { cacheDir, metaPath, compilerProof, plugins, system, privateFallback, } = paths;
    const canChangeRuntimeBuild = paths.canChange;
    const { DependencyBuildGeneration, EmitOwnershipIndex, RuntimeEmitProvenance, SourceBuildCacheLayout, privateRuntimeRootDir, projectModuleOptions, resolveSourceBuildCachePaths, runBuild, runtimeCompilerArgs, runtimeEmitProfile, } = runtimeBuildPath();
    const project = paths.project ?? readPluginDescriptorProjectConfig(tsconfig);
    const compilerCacheDir = dependencyCompilerCache(project.root, cacheDir);
    const publicationRun = privateFallback
        ? undefined
        : dependencyPublicationRunDir();
    const parkIn = system === undefined || publicationRun === system.run
        ? publicationRun
        : undefined;
    const generation = DependencyBuildGeneration.newDependencyGeneration();
    const emitDir = DependencyBuildGeneration.dependencyGenerationDir(cacheDir, generation);
    if (canChangeRuntimeBuild === undefined)
        node_fs_1.default.rmSync(emitDir, { force: true, recursive: true });
    else {
        if (!canChangeRuntimeBuild(emitDir))
            throw new Error(`ttsx: unsafe system dependency output: ${emitDir}`);
        node_fs_1.default.mkdirSync(cacheDir, { recursive: true });
        node_fs_1.default.mkdirSync(emitDir);
    }
    try {
        if (canChangeRuntimeBuild === undefined)
            node_fs_1.default.mkdirSync(emitDir, { recursive: true });
        const result = runBuild({
            cwd: project.root,
            cacheDir: compilerCacheDir,
            bundleRuntimeOutputs: true,
            runtimeCacheDir: privateFallback ||
                process.env.TTSX_DISABLE_CACHE === "1" ||
                process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD === "1"
                ? undefined
                : node_path_1.default.join(system?.cache ??
                    runtimeRecordStore()?.root ??
                    compilerCacheDir ??
                    resolveSourceBuildCachePaths(project.root).root, SourceBuildCacheLayout.RUNTIME_BUILD_CACHE_DIRNAME),
            forceEmitProvenance: true,
            // Emit-only means diagnostics never withhold the emit, so a dependency's
            // own `noEmitOnError` is switched off: honoured, it would turn any
            // diagnostic into an empty output and the isolated fallback below.
            passthrough: [
                ...runtimeCompilerArgs(project),
                "--noEmitOnError",
                "false",
            ],
            emit: true,
            outDir: emitDir,
            // Every output this build writes stays in ttsx's private directory: a
            // declared `declarationDir`, `tsBuildInfoFile`, or `outFile`, and any
            // output location forwarded on the command line, would otherwise land in
            // the user's tree.
            isolateOutputsTo: emitDir,
            // The generation directory is an `outDir` this lane injected, not one the
            // dependency declared. Private ordinary emit uses a volume-root layout
            // without restricting imported sources to the config directory; declared
            // and composite roots keep their compiler containment policy. The same
            // root is published by resolveDependencySourceRoot below.
            pinInferredRootDir: true,
            // Compiler containment uses the same lexical spelling as its inputs;
            // resolveDependencySourceRoot separately owns physical serving lookup.
            privateEmitRootDir: privateRuntimeRootDir(project.root, project.compilerOptions.rootDir, project.compilerOptions.composite),
            // Emit a source map on the transient dependency emit (it never reaches the
            // dependency's published `lib/`) so the serve path can inline it under the
            // source URL, but only when the dependency configures none itself. Routed
            // as a dedicated build option, not a forwarded tsgo flag, so it never
            // reaches a native plugin host's argument parser.
            forceRuntimeSourceMap: runtimeEmitProfile(project).forceRuntimeSourceMap,
            // Honour the dependency's own transform plugins: a source-shipping package
            // can itself depend on a transform (e.g. a fixture whose values are built
            // with `typia.createRandom`), and its runtime behaviour is wrong without it.
            // `runBuild` runs on this main thread, so its plugin resolution works the
            // same as the entry build's. A run started with `--no-plugins` keeps that
            // disabled policy across dependency projects. Loading a plugin descriptor
            // (`TTSC_PLUGIN_DESCRIPTOR_LOAD`) also disables plugins: its own — possibly
            // self-hosting — transform must NOT run, or it re-enters plugin loading and
            // deadlocks, so every dependency in that graph builds with plugins off.
            plugins,
            quiet: true,
            resolvedProject: project,
            // Emit only: the entry project's up-front check is the type gate. A
            // dependency build pulls its own transitive sources into the program and
            // would otherwise fail on type diagnostics that belong to those packages
            // under their own (laxer) config — e.g. unused-type-parameter warnings in a
            // transitively imported library. We still want the type-aware emit (for
            // type-only elision), just not the error gate.
            skipDiagnosticsCheck: true,
            tsconfig,
            // Storing the build would read its outputs back while the program
            // waits for this module (samchon/ttsc#1859); it is left to the launcher.
            // A prebuild worker, which nobody waits for once it built, stores it.
            runtimePublicationRunDir: parkIn,
            deferRuntimePublication: prebuilding && parkIn !== undefined
                ? (publication) => prebuiltPublications.push(publication)
                : undefined,
            runtimeBuildRunDir: system?.run ?? publicationRun,
            canChangeRuntimeBuild,
        });
        // Success is "the project wrote JavaScript", not the exit status: the build is
        // emit-only, so diagnostics do not fail it, and a native transform host
        // (typia, @ttsc/banner, …) writes its output on its own. A genuinely empty
        // output directory is the real failure; the caller then falls back to
        // isolated emit of the one file.
        const emittedProjectMarkers = canChangeRuntimeBuild === undefined
            ? undefined
            : RuntimeProjectMarker_1.RuntimeProjectMarker.capture(emitDir, result.emittedSources ?? {});
        if (!runtimeBuildPath().readDependencyCache.canUseEmit(emitDir, emitDir, result.emittedSources ?? {}, canChangeRuntimeBuild, emittedProjectMarkers))
            throw new Error(`ttsx: unsafe system dependency output: ${emitDir}`);
        if (!DependencyBuildGeneration.emittedAnything(emitDir, result.bundledOutputs === true)) {
            E2ETrace_1.E2ETrace.runtimePreparation("", tsconfig, "unconsumed", "dependency-project-empty-emit", {
                moduleOptions: projectModuleOptions(project.compilerOptions),
                selectedTsconfig: tsconfig,
                buildScope: "project",
                nativeBuildFailure: {
                    status: result.status,
                    stdout: result.stdout,
                    stderr: result.stderr,
                },
            });
            throw new EmptyProjectEmitError([
                `ttsx: dependency build produced no output for ${tsconfig}`,
                result.stderr || result.stdout,
            ]
                .filter((line) => line.trim().length !== 0)
                .join("\n"));
        }
        // Absence above serves and publishes nothing. Every actual emitted byte
        // still requires the selected producer's authoritative ownership record.
        const emittedSources = result.emittedSources;
        const emittedSourceProofFailures = result.emittedSourceProofFailures;
        if (!RuntimeEmitProvenance.isRecord(emittedSources)) {
            throw new Error(`ttsx: dependency build of ${tsconfig} did not report authoritative emit provenance`, { cause: result });
        }
        const rootDir = resolveDependencySourceRoot(project);
        const moduleOptions = projectModuleOptions(project.compilerOptions);
        const outputs = EmitOwnershipIndex.listOutputs(emitDir, result.bundledOutputs === true);
        assertCompilerStillCurrent(tsconfig, compilerProof);
        publishDependencyMeta(metaPath, {
            generation,
            bundledOutputs: result.bundledOutputs,
            moduleOptions,
            outputs,
            rootDir,
            emittedSources,
            emittedProjectMarkers,
            emittedSourceProofFailures,
        });
        return {
            emitDir,
            bundledOutputs: result.bundledOutputs,
            moduleOptions,
            outputs,
            rootDir,
            emittedSources,
            emittedProjectMarkers,
            emittedSourceProofFailures,
        };
    }
    catch (error) {
        if (canChangeRuntimeBuild?.(emitDir) === false)
            throw error;
        throwAfterFailedArtifactCleanup(error, emitDir, true);
    }
}
/**
 * Identify the launcher-owned directory that can keep this process's builds
 * after every reader has stopped. With no launcher or during descriptor
 * loading, the cache publishes in place.
 */
function dependencyPublicationRunDir() {
    const runDir = process.env.TTSX_RUNTIME_RUN_DIR;
    if (runDir === undefined ||
        !node_path_1.default.isAbsolute(runDir) ||
        process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD === "1")
        return undefined;
    return runDir;
}
/**
 * Publish the completion marker atomically: write it to a private temp name in
 * the same directory, then rename onto `metaPath`. Successful native rename
 * replaces the whole marker rather than writing it in place; refusal propagates
 * with an attempted temporary-file cleanup. The producer calls this after emit
 * presence and provenance checks. Stable layout and retained immutable emit
 * remain cooperative premises, and no fsync establishes crash durability.
 */
function publishDependencyMeta(metaPath, meta) {
    const tmp = `${metaPath}.${process.pid}.${Date.now()}.${node_crypto_1.default
        .randomBytes(6)
        .toString("hex")}.tmp`;
    try {
        node_fs_1.default.writeFileSync(tmp, JSON.stringify(meta), "utf8");
        node_fs_1.default.renameSync(tmp, metaPath);
    }
    catch (error) {
        throwAfterFailedArtifactCleanup(error, tmp, false);
    }
}
/**
 * Remove only the artifact owned by the failed publication. Preserve its
 * original failure; a refused removal adds a second causal outcome rather than
 * replacing the compiler or marker error with a filesystem error.
 */
function throwAfterFailedArtifactCleanup(error, location, recursive) {
    try {
        node_fs_1.default.rmSync(location, { force: true, recursive });
    }
    catch (cleanupError) {
        throw new AggregateError([error, cleanupError], `ttsx: publication failed and its private artifact could not be removed: ${location}`, { cause: error });
    }
    throw error;
}
/**
 * A complete project build with no JavaScript does not establish root
 * ownership.
 */
class EmptyProjectEmitError extends Error {
}
/**
 * The config of the project that owns `real`: its nearest `tsconfig.json`, or,
 * when that config is a solution that does not contain the file, the referenced
 * project that does. `null` when no config owns the file at all.
 */
function owningTsconfig(real) {
    const { RuntimeProjectOwnership, resolveOwningProjectConfig } = runtimeBuildPath();
    // The nearest config of a directory is looked up once per process, the
    // lifetime of the project build it selects; every module of a directory
    // asked again and stat-ed each candidate (samchon/ttsc#1852). A descriptor
    // evaluation records those candidates as its inputs, so it keeps asking.
    const directory = node_path_1.default.dirname(real);
    const recording = process.env.TTSC_PLUGIN_DESCRIPTOR_INPUTS_ACTIVE === "1";
    let nearest = recording ? undefined : nearestConfigs.get(directory);
    if (nearest === undefined) {
        nearest = RuntimeProjectOwnership.nearestTsconfig(real, recordPluginDescriptorProjectInputs);
        if (!recording)
            nearestConfigs.set(directory, nearest);
    }
    if (nearest === null)
        return null;
    // The project this selects is built once per process (`ensureProjectBuilt`),
    // so the reference roots that select it are kept for the process as well;
    // re-expanding them for every module cost a compiler run per referenced
    // project (samchon/ttsc#1747). A file created after an expansion is still
    // expanded for afresh.
    return resolveOwningProjectConfig({
        expansions: ownerExpansions,
        file: real,
        onConfig: (config) => recordPluginDescriptorProjectInputs([config]),
        tsconfig: nearest,
        unreferenced: unreferencedConfigs,
    });
}
/**
 * Configs `owningTsconfig` found to declare no reference, with the metadata
 * they had; an unchanged one owns its files without being parsed per module.
 */
const unreferencedConfigs = new Map();
/** The nearest config of each directory a served module lived in. */
const nearestConfigs = new Map();
/** Reference roots `owningTsconfig` expanded in this process, by config. */
const ownerExpansions = new Map();
function readFileOrNull(file) {
    if (file === null) {
        return null;
    }
    try {
        return node_fs_1.default.readFileSync(file, "utf8");
    }
    catch {
        return null;
    }
}
/**
 * The private layout root a dependency's emit mirrors, in physical spelling.
 * Ordinary undeclared roots use the volume root, while declared and composite
 * roots retain their compiler containment. Argument composition and serving
 * metadata use the same selection; the output ledger proves source ownership.
 *
 * Both branches need the pass, for different reasons. A declared `rootDir`
 * arrives from `readProjectConfig` joined against the config that declared it
 * but never resolved, so a `rootDir` that is itself a symlinked directory stays
 * unresolved. `project.root` arrives through plain `fs.realpathSync`, which
 * follows reparse points but leaves a Windows 8.3 component alone — and
 * {@link realPath} uses `fs.realpathSync.native`, which expands it. The
 * ownership index resolves both sides itself, so a stale spelling cannot make
 * it answer wrongly, but a physical one keeps every lookup on its cheap forward
 * mirror instead of the inverse scan.
 *
 * The entry lane applies the same private-root policy and physical-resolution
 * pass. Volume roots do not enumerate or authorize other source files.
 */
function resolveDependencySourceRoot(project) {
    const { DependencyBuildGeneration, privateRuntimeRootDir } = runtimeBuildPath();
    const rootDir = project.compilerOptions.rootDir;
    return DependencyBuildGeneration.resolvePhysicalPath(privateRuntimeRootDir(project.root, rootDir, project.compilerOptions.composite));
}
/**
 * Map the JavaScript extension a relative `specifier` carries to the TypeScript
 * source extensions tsgo would have emitted it from. Running from source, a
 * `"./x.js"` import (whether authored or rewritten from `"./x.ts"` by
 * `--rewriteRelativeImportExtensions`) has no `.js` on disk — only `./x.ts`.
 */
const JS_TO_TS_EXTENSIONS = new Map([
    [".js", [".ts", ".tsx"]],
    [".jsx", [".tsx"]],
    [".mjs", [".mts"]],
    [".cjs", [".cts"]],
]);
/** Candidate sources that can satisfy one missing JavaScript spelling. */
function typescriptSourcesForJavaScriptSpecifier(file) {
    const extension = node_path_1.default.extname(file).toLowerCase();
    const substitutions = JS_TO_TS_EXTENSIONS.get(extension);
    if (substitutions === undefined)
        return [];
    const stem = file.slice(0, file.length - extension.length);
    return substitutions.map((candidate) => stem + candidate);
}
/**
 * Rescue a `specifier` that Node's resolver rejected: map a JavaScript
 * extension back to its TypeScript source, or probe candidate extensions /
 * directory indexes for an extensionless form. Returns a `file:` URL for the
 * first match, or `null` when nothing matches.
 *
 * Handles two shapes:
 *
 * - A relative specifier (`./x`) resolved against a `file:` parent — a normal
 *   `import`/`require` inside a served module;
 * - An already-absolute specifier with no parent — the main entry of a
 *   `child_process.fork(__dirname + "/servant.js")`. fork's main module reaches
 *   the resolve hook as an absolute `.js` path with `parentURL` undefined, and
 *   run-from-source ships only the `.ts`, so without this the child dies with
 *   `Cannot find module servant.js` and a tgrid master waits on it forever.
 */
function probeRescuableSpecifier(specifier, parentURL) {
    // A `?query` / `#hash` suffix is part of module identity, not the path; strip
    // it before resolving and re-attach it to the resolved URL so a loader keying
    // on the suffix (and `import.meta.url`) sees it preserved.
    const suffixStart = specifier.search(/[?#]/);
    const suffix = suffixStart === -1 ? "" : specifier.slice(suffixStart);
    const pathname = suffixStart === -1 ? specifier : specifier.slice(0, suffixStart);
    let base;
    if (isRelativeSpecifier(specifier)) {
        if (parentURL === undefined || !parentURL.startsWith("file:")) {
            return null;
        }
        const parentDir = node_path_1.default.dirname((0, node_url_1.fileURLToPath)(parentURL));
        base = node_path_1.default.resolve(parentDir, pathname);
    }
    else if (node_path_1.default.isAbsolute(pathname)) {
        base = pathname;
    }
    else {
        return null;
    }
    const withSuffix = (candidate) => (0, node_url_1.pathToFileURL)(candidate).href + suffix;
    const jsExtension = node_path_1.default.extname(base).toLowerCase();
    const tsExtensions = JS_TO_TS_EXTENSIONS.get(jsExtension);
    if (tsExtensions !== undefined) {
        const stem = base.slice(0, base.length - jsExtension.length);
        for (const extension of tsExtensions) {
            const candidate = stem + extension;
            if (RuntimeFilesystem_1.RuntimeFilesystem.isFile(candidate)) {
                return withSuffix(candidate);
            }
        }
        return null;
    }
    if (hasConcreteExtension(pathname)) {
        return null;
    }
    for (const extension of RESOLVABLE_EXTENSIONS) {
        const candidate = base + extension;
        if (RuntimeFilesystem_1.RuntimeFilesystem.isFile(candidate)) {
            return withSuffix(candidate);
        }
    }
    for (const extension of RESOLVABLE_EXTENSIONS) {
        const candidate = node_path_1.default.join(base, `index${extension}`);
        if (RuntimeFilesystem_1.RuntimeFilesystem.isFile(candidate)) {
            return withSuffix(candidate);
        }
    }
    return null;
}
function isRelativeSpecifier(specifier) {
    return (specifier === "." ||
        specifier === ".." ||
        specifier.startsWith("./") ||
        specifier.startsWith("../"));
}
/** True when `specifier` already carries an extension Node can load directly. */
function hasConcreteExtension(specifier) {
    return /\.(?:[cm]?jsx?|json|node|[cm]?tsx?)$/i.test(specifier);
}
function isTypeScriptSource(filename) {
    return TYPESCRIPT_EXTENSIONS.some((extension) => filename.endsWith(extension));
}
//# sourceMappingURL=installRuntimeHooks.js.map