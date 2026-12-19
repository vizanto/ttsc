"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSourcePlugin = buildSourcePlugin;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const E2ETrace_1 = require("../../../internal/E2ETrace");
const OwnedSynchronousProcess_1 = require("../../../internal/OwnedSynchronousProcess");
const SourceNativeRetirement_1 = require("../../../internal/SourceNativeRetirement");
const createProjectTempDirectory_1 = require("../../../internal/createProjectTempDirectory");
const runHoldingLock_1 = require("../../../internal/runHoldingLock");
const GoSourceInputs_1 = require("./GoSourceInputs");
const GoToolResolution_1 = require("./GoToolResolution");
const GoWorkspaceEnvironment_1 = require("./GoWorkspaceEnvironment");
const NativeSourcePackages_1 = require("./NativeSourcePackages");
const PluginBinaryUse_1 = require("./PluginBinaryUse");
const PluginBuildEnvironmentWitness_1 = require("./PluginBuildEnvironmentWitness");
const PluginBuildLockProtocol_1 = require("./PluginBuildLockProtocol");
const PluginContentIdentities_1 = require("./PluginContentIdentities");
const SourceBuildCacheLayout_1 = require("./SourceBuildCacheLayout");
const SourcePackageArtifacts_1 = require("./SourcePackageArtifacts");
const SourcePluginAdmission_1 = require("./SourcePluginAdmission");
const SourcePluginWorkspace_1 = require("./SourcePluginWorkspace");
const acquirePluginBuildLock_1 = require("./acquirePluginBuildLock");
const computeCacheKey_1 = require("./computeCacheKey");
const createExternalSourceSnapshotLayout_1 = require("./createExternalSourceSnapshotLayout");
const ensureExecutableGoToolchain_1 = require("./ensureExecutableGoToolchain");
const goToolchainVariables_1 = require("./goToolchainVariables");
const pluginModuleReplaceDirectories_1 = require("./pluginModuleReplaceDirectories");
const pluginSourceDigest_1 = require("./pluginSourceDigest");
const pruneGoBuildCacheRoot_1 = require("./pruneGoBuildCacheRoot");
const prunePackageArtifactRoot_1 = require("./prunePackageArtifactRoot");
const prunePluginCacheRoot_1 = require("./prunePluginCacheRoot");
const reclaimPluginBuildLock_1 = require("./reclaimPluginBuildLock");
const releasePluginBuildLock_1 = require("./releasePluginBuildLock");
const resolveGoCompiler_1 = require("./resolveGoCompiler");
const resolvePluginGoModule_1 = require("./resolvePluginGoModule");
const resolveSourceBuildCachePaths_1 = require("./resolveSourceBuildCachePaths");
const spawnGoTool_1 = require("./spawnGoTool");
const waitForPluginBinary_1 = require("./waitForPluginBinary");
const withGoBuildCacheLease_1 = require("./withGoBuildCacheLease");
/**
 * Build one Go source plugin into a cached executable.
 *
 * `opts.env` is the effective environment for this build; the caller merges
 * inherited and constructor layers using native environment-name identity so a
 * programmatic `TtscCompiler` instance can pin its own Go toolchain
 * (`TTSC_GO_BINARY`), Go build cache (`TTSC_GO_CACHE_DIR`), and Go build
 * variables (`GOFLAGS`, `CGO_*`, …) without mutating the shared `process.env`.
 * CLI callers omit it and inherit `process.env`, so ambient behavior is
 * unchanged.
 *
 * The cache key includes source and toolchain readings. The toolchain witness
 * must hold before Go reads replacement metadata during keying. Before
 * publication the scratch inputs are compared with their recorded digests and
 * the external toolchain witness is checked. Caller-supplied digests must
 * describe the intended inputs. Metadata-based witnesses and sequential
 * observations do not pin files against concurrent changes. Detected
 * differences fail publication. A changed toolchain discards the owned attempt,
 * then takes a new reading and executes or admits under its new key, for at
 * most three epochs. Source readings and request variables stay fixed; native,
 * source and cleanup failures do not retry. Only the successful epoch publishes
 * caller digests. The Go-owned object cache retains Go's tool/action identity
 * semantics; these attempts discard ttsc's failed binary and scratch, not Go's
 * object entries. Optional loader-required package ownership enters the key.
 * Its cold producer admits the entry and linked sources through Go metadata in
 * the actual materialized workspace before compilation; legacy cache artifacts
 * have a different key. Existing binary hits trust the cache producer and key
 * rather than rehashing executable bytes. Default caches are managed locally,
 * while explicit roots retain caller-managed pruning policy; a managed cache is
 * size-pruned after a binary this process compiled, never after adopting one
 * another process published. Every returned cache key registers a reader token
 * retained by this process until exit; registration shares the
 * builder/collector lease, and other consumers register independent readers.
 * Failure to establish ownership propagates. Private opt-in tracing records the
 * mandatory key-creation and pre-build witness gates and adds one diagnostic
 * observation after Go returns. That diagnostic read adds metadata work, not
 * publication permission. A discarded epoch is separately recorded when the
 * bounded build owner starts again.
 *
 * Explicit worker scopes check cancellation between build phases, copied source
 * entries and native commands, including reader admission and final
 * publication. Observed cancellation releases held leases and scratch without
 * starting a new post-build maintenance pass. Native calls and delegated
 * hashing can delay observation; these checkpoints do not impose a hard
 * execution deadline. A watch owner can receive external observations on final
 * failure. These observations support recovery and do not enter the successful
 * digest maps.
 *
 * @evidence contracts/common.md#principled-implementation Each of at most three toolchain epochs compares materialized source digests and checks its own pre-read witness before Go reads replacement metadata, before build or publication, and before cache adoption. A changed epoch publishes nothing and starts again only after its scratch and key lease finish; first source readings and request variables remain fixed. Caller digest maps receive only successful authority. Opted-in cancellation guards stage, copy-entry, native-command, reader and publication admission, while cleanup still finishes. Metadata observations are not an atomic snapshot, and existing executable bytes remain trusted cache-producer output.
 * @evidence contracts/common.md#clear-and-simple-design One owner sequences target resolution, key creation, cache selection and fenced build coordination; private helpers own scratch materialization, Go workspace semantics and publication cleanup.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A changed witness is never overwritten or accepted. A fresh epoch takes a new toolchain reading and performs the actual build or qualified adoption; source, native and cleanup failures stay terminal. No selected SDK tool is warmed by a special command, and no foreign environment or memo is rebased. Shared Go objects retain their owner's toolID/actionID contract; same-version custom tool semantics beyond that contract are not newly guaranteed.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain effective environment, recorded-input comparisons and their trust/observation limits, reader registration and managed versus explicit roots; option-map comments state their reading provenance with blank member separation.
 * @evidence contracts/portability.md#os-neutral-implementation Node path/physical-cache/temp APIs preserve native identities; executable resolution and Windows command handling are isolated owners, and the binary filename explicitly follows its executable platform.
 * @evidence contracts/performance.md#efficient-algorithms At most three epochs redo native toolchain observation, key construction, materialization and guarded admission; the first can key on the load's witnessed same-directory reading instead of observing the toolchain again, and later ones always observe it. Each can run one Go build, preceded by one batched package metadata command when the loader requires ownership admission. The shared compiler reader can itself make three version observations, hence at most nine such cold observations for a persistently moving compiler and no build when its key witness fails. Full-file bytes, entries, path/sort text, contributors, external trees and witness populations drive work. Scoped cancellation is sampled between phases/entries/commands and does not bound native calls or delegated hashing. First source digest readings are reused across epochs, while each scratch is independently checked. Existing lock contention has its separate wait budget and native Go compiler work remains delegated.
 * @evidence contracts/performance.md#reuse-equivalent-work Existing binaries and concurrent builders share the version/platform/source/environment key with reader admission before return, assuming trustworthy cache producers and supplied digest maps. The key's content digests come from the record store when their separable metadata still matches, so a new process does not read unchanged sources, SDK or compiler bytes to find an existing binary (#1722). Fixed trimpath compilation removes disposable snapshot paths from Go object identities. Shared load readings and sequential source/toolchain comparisons reject observed changes; metadata reuse and unobserved concurrent mutation remain the underlying witnesses' limits.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Scratch directories and build/cache leases have finally-based cleanup, including cancellation; cancelled work admits no new post-build prune pass. Scratch removal or lease cleanup can fail, and selected synchronous child settlement does not join arbitrary descendants. Repeated commands can repeat external tool effects; only ttsc-owned failed outputs are discarded, and Go-owned object entries retain their existing lifetime. Pending binary cleanup is best-effort. Reader tokens and their process map grow with distinct physical keys until process exit. Managed pruning attempts age/LRU reclamation while protecting live, unknown and selected entries, so it is not a hard disk bound; explicit roots remain caller-managed.
 */
function buildSourcePlugin(opts) {
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    const env = SidecarEnvironment_1.SidecarEnvironment.merge(opts.env ?? process.env);
    // Source authority belongs to the request, not to a discarded toolchain
    // epoch. Keep its first readings even when the toolchain is read again.
    const sourceDigests = new Map(opts.sourceDigests);
    let recoveryWitness;
    for (let attempt = 0;; attempt += 1) {
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        const environmentDigests = new Map(opts.environmentDigests);
        // Only the first epoch may key on a reading taken before it; a discarded
        // epoch means the toolchain moved, so later ones read it again.
        const environmentWitnesses = opts.environmentWitnesses === undefined
            ? undefined
            : new Map(attempt === 0 ? opts.environmentWitnesses : []);
        try {
            const { binary, workspaceEnvironment } = buildSourcePluginAttempt(attempt === 0
                ? { ...opts, environmentWitnesses }
                : { ...opts, environmentWitnesses, goModReaders: undefined }, env, sourceDigests, environmentDigests, opts.onWorkspaceFailure === undefined
                ? undefined
                : (witness) => {
                    recoveryWitness = witness;
                });
            OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
            for (const [directory, digest] of sourceDigests)
                opts.sourceDigests?.set(directory, digest);
            for (const [directory, digest] of environmentDigests)
                opts.environmentDigests?.set(directory, digest);
            for (const [directory, witness] of environmentWitnesses ?? [])
                opts.environmentWitnesses?.set(directory, witness);
            opts.onWorkspaceEnvironment?.(workspaceEnvironment);
            return binary;
        }
        catch (error) {
            if (!(error instanceof PluginBuildEnvironmentChangedError) ||
                !error.retryable ||
                attempt === 2) {
                if (recoveryWitness !== undefined)
                    opts.onWorkspaceFailure?.(new Map(recoveryWitness));
                throw error;
            }
            E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-environment-epoch-discarded", {
                pluginName: opts.pluginName,
                attempt: attempt + 1,
            });
        }
    }
}
(function (buildSourcePlugin) {
    /**
     * Download the Go modules one source plugin's build resolves into the
     * caller's module cache, without building the plugin.
     */
    function downloadModules(opts) {
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        const env = SidecarEnvironment_1.SidecarEnvironment.merge(opts.env ?? process.env);
        const sourceDigests = new Map(opts.sourceDigests);
        const environmentDigests = new Map(opts.environmentDigests);
        const keyed = keySourceBuild(opts, env, sourceDigests, environmentDigests);
        const scratchDir = (0, createProjectTempDirectory_1.createProjectTempDirectory)(`ttsc-plugin-${keyed.originKey}-`, opts.baseDir, [
            keyed.dir,
            ...keyed.overlayDirs,
            ...keyed.contributors.map((input) => input.source),
        ]);
        let taskFailure;
        try {
            SourceNativeRetirement_1.SourceNativeRetirement.register({
                fenceRoot: scratchDir,
                retainedPaths: [scratchDir],
            });
            OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
            prepareSourceWorkspace({
                projectRoot: opts.baseDir,
                contributors: keyed.contributors,
                dir: keyed.dir,
                entry: keyed.entry,
                env,
                goBinary: keyed.goBinary,
                goModReader: keyed.goModReader,
                keyedDigests: sourceDigests,
                overlayDirs: keyed.overlayDirs,
                pluginName: opts.pluginName,
            }, scratchDir);
            requireBuildEnvironment(keyed.environmentWitness, opts.pluginName, "module-download");
            runGoModDownload(scratchDir, opts.pluginName, keyed.goBinary, env, opts.baseDir);
        }
        catch (error) {
            taskFailure = { error };
            throw error;
        }
        finally {
            SourceNativeRetirement_1.SourceNativeRetirement.releaseResource(scratchDir, () => {
                node_fs_1.default.rmSync(scratchDir, {
                    recursive: true,
                    force: true,
                    maxRetries: 10,
                    retryDelay: 100,
                });
            }, taskFailure);
        }
        for (const [directory, digest] of sourceDigests)
            opts.sourceDigests?.set(directory, digest);
        for (const [directory, digest] of environmentDigests)
            opts.environmentDigests?.set(directory, digest);
    }
    buildSourcePlugin.downloadModules = downloadModules;
})(buildSourcePlugin || (exports.buildSourcePlugin = buildSourcePlugin = {}));
function keySourceBuild(opts, env, sourceDigests, environmentDigests, retainRecoveryWitness) {
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    const { dir, entry, source } = resolveSourceBuildTarget(opts);
    const overlayDirs = [
        ...(opts.overlayDirs ??
            SourcePluginWorkspace_1.SourcePluginWorkspace.withCompilerSource(SourcePluginWorkspace_1.SourcePluginWorkspace.findTtscOverlayDirs(), env)),
    ].sort();
    const contributors = opts.contributors ?? [];
    const compiler = (0, resolveGoCompiler_1.resolveGoCompiler)(env);
    const environmentWitness = new Map();
    retainRecoveryWitness?.(environmentWitness);
    const goBinary = GoToolResolution_1.GoToolResolution.resolveGoToolForBuild(compiler.binary, env, dir, environmentWitness);
    (0, ensureExecutableGoToolchain_1.ensureExecutableGoToolchain)(goBinary, compiler.bundled);
    if (node_path_1.default.isAbsolute(goBinary))
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(environmentWitness, goBinary);
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    const identities = opts.identities ??
        PluginContentIdentities_1.PluginContentIdentities.open({
            projectRoot: opts.baseDir,
            cacheDir: opts.cacheDir,
            env,
            sources: [
                dir,
                ...overlayDirs,
                ...contributors.map((contributor) => contributor.source),
            ],
        });
    // The digest of every directory the key covers, as the key read it, which
    // the build proves against what it compiled.
    const goModReader = SourcePluginWorkspace_1.SourcePluginWorkspace.createGoModReader(goBinary, opts.pluginName, env, opts.goModReaders, identities, opts.baseDir);
    const originKey = (0, computeCacheKey_1.computeCacheKey)({
        contributors,
        packageOwnership: opts.packageOwnership,
        dir,
        entry,
        env,
        environmentWitness,
        goModReader: {
            read: (directory, diagnosticPlugin) => {
                // Keying reads the environment before asking Go to interpret local
                // replacements. A moved toolchain ends the epoch before that second
                // Go read can observe a different launcher.
                requireBuildEnvironment(environmentWitness, opts.pluginName, "key-module-reading");
                return goModReader.read(directory, diagnosticPlugin);
            },
        },
        filesystem: opts.filesystem,
        goBinary,
        identities,
        overlayDirs,
        projectRoot: opts.baseDir,
        environmentDigests,
        environmentWitnesses: opts.environmentWitnesses,
        sourceDigests,
        ttscVersion: opts.ttscVersion,
        tsgoVersion: opts.tsgoVersion,
    });
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    // Native observations taken since the key's last reading. The checks that
    // follow before another reading (a workspace recall, the workspace key and a
    // cache hit) compare against them instead of observing the same unchanged
    // toolchain again; a reading starts a new map.
    let settled = new Map();
    const unchanged = PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.holds(environmentWitness, "key-created", settled);
    if (process.env.TTSC_E2E_TRACE) {
        E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-environment-key-created", {
            pluginName: opts.pluginName,
            goBinary,
            key: originKey,
            dir,
            entry,
            sourceDigestsJson: JSON.stringify(Object.fromEntries(sourceDigests)),
            overlayDirsJson: JSON.stringify(overlayDirs),
            contributorNamesJson: JSON.stringify(contributors.map((contributor) => contributor.name)),
            unchanged,
        });
    }
    if (!unchanged)
        throw pluginBuildEnvironmentChanged(opts.pluginName);
    return {
        compiler,
        contributors,
        dir,
        entry,
        environmentWitness,
        goBinary,
        goModReader,
        identities,
        originKey,
        overlayDirs,
        settled,
        source,
    };
}
/** One fresh toolchain reading and its guarded cache admission or build. */
function buildSourcePluginAttempt(opts, env, sourceDigests, environmentDigests, retainRecoveryWitness) {
    const keyed = keySourceBuild(opts, env, sourceDigests, environmentDigests, retainRecoveryWitness);
    const { compiler, contributors, dir, entry, environmentWitness, goBinary, goModReader, identities, originKey, overlayDirs, source, } = keyed;
    let settled = keyed.settled;
    const paths = (0, resolveSourceBuildCachePaths_1.resolveSourceBuildCachePaths)(opts.baseDir, opts.cacheDir, env);
    SourcePluginAdmission_1.SourcePluginAdmission.requireCachesOutsideSources([paths.root, paths.goBuildRoot], [...sourceDigests.keys()]);
    let preparedDirectory;
    let taskFailure;
    try {
        let key = originKey;
        let workspaceEnvironment = {
            matchesSource: true,
            qualified: true,
            witness: environmentWitness,
        };
        if (!GoWorkspaceEnvironment_1.GoWorkspaceEnvironment.canUseOrigin(env, environmentWitness)) {
            const originQualified = PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.hasToolchainProof(environmentWitness);
            // The binary key carries the module's Go reading, which keys the whole
            // environment; the workspace adds only what can make it select another
            // toolchain (samchon/ttsc#1951).
            const identity = [
                "binary",
                originKey,
                goBinary,
                (0, goToolchainVariables_1.goToolchainVariables)(env),
            ];
            const kept = GoWorkspaceEnvironment_1.GoWorkspaceEnvironment.recall(identities, identity, settled);
            let workspace = kept;
            let freshWorkspace;
            let qualified = true;
            let local = true;
            if (workspace === undefined) {
                preparedDirectory = (0, createProjectTempDirectory_1.createProjectTempDirectory)(`ttsc-plugin-${originKey}-`, opts.baseDir, [dir, ...overlayDirs, ...contributors.map((input) => input.source)]);
                SourceNativeRetirement_1.SourceNativeRetirement.register({
                    fenceRoot: preparedDirectory,
                    retainedPaths: [preparedDirectory],
                });
                prepareSourceWorkspace({
                    projectRoot: opts.baseDir,
                    contributors,
                    dir,
                    entry,
                    env,
                    goBinary,
                    goModReader,
                    keyedDigests: sourceDigests,
                    overlayDirs,
                    pluginName: opts.pluginName,
                }, preparedDirectory);
                const observed = GoWorkspaceEnvironment_1.GoWorkspaceEnvironment.observe({
                    directory: preparedDirectory,
                    env,
                    filesystem: opts.filesystem,
                    goBinary,
                    identities,
                    projectRoot: opts.baseDir,
                });
                workspace = observed;
                freshWorkspace = observed;
                qualified = observed.qualified;
                local = observed.replayable;
                settled = new Map();
            }
            PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.join(environmentWitness, workspace.witness);
            const sourceEnvironment = environmentDigests.get(node_path_1.default.resolve(dir));
            const sameEnvironment = workspace.value === sourceEnvironment;
            workspaceEnvironment = {
                matchesSource: originQualified && qualified && local && sameEnvironment,
                qualified,
                witness: preparedDirectory === undefined
                    ? environmentWitness
                    : GoWorkspaceEnvironment_1.GoWorkspaceEnvironment.externalWitness(preparedDirectory, environmentWitness, env),
            };
            retainRecoveryWitness?.(workspaceEnvironment.witness);
            requireBuildEnvironment(environmentWitness, opts.pluginName, "workspace-key-created", settled);
            if (preparedDirectory !== undefined && freshWorkspace !== undefined)
                GoWorkspaceEnvironment_1.GoWorkspaceEnvironment.remember(identities, identity, preparedDirectory, freshWorkspace);
            key = GoWorkspaceEnvironment_1.GoWorkspaceEnvironment.binaryKey(originKey, sourceEnvironment, workspace.value, qualified);
        }
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        const managePluginCache = !opts.cacheDir && !env.TTSC_CACHE_DIR;
        if (managePluginCache) {
            SourceBuildCacheLayout_1.SourceBuildCacheLayout.markDefaultWorkspaceCacheRoot(paths.root);
        }
        const manageGoBuildCache = shouldManageSourceBuildCaches(paths, opts.cacheDir, env);
        const pluginRoot = managePluginCache
            ? SourceBuildCacheLayout_1.SourceBuildCacheLayout.canonicalPluginCacheRoot(paths.pluginRoot)
            : paths.pluginRoot;
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        SourceBuildCacheLayout_1.SourceBuildCacheLayout.maybePruneSourceBuildCaches({ ...paths, pluginRoot }, opts.cacheDir, env);
        const cacheDir = managePluginCache
            ? canonicalPluginCacheEntry(pluginRoot, key)
            : node_path_1.default.join(pluginRoot, key);
        const binaryName = process.platform === "win32" ? "plugin.exe" : "plugin";
        const binaryPath = node_path_1.default.join(cacheDir, binaryName);
        const retirementRoot = PluginBuildLockProtocol_1.PluginBuildLockProtocol.pluginBuildLockProtocolDir(`${cacheDir}.lock`);
        SourceNativeRetirement_1.SourceNativeRetirement.assertAvailable(retirementRoot);
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        if (!SourceNativeRetirement_1.SourceNativeRetirement.isProtected(retirementRoot) &&
            node_fs_1.default.existsSync(binaryPath) &&
            PluginBinaryUse_1.PluginBinaryUse.holds(cacheDir)) {
            requireBuildEnvironment(environmentWitness, opts.pluginName, "cache-hit", settled);
            OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
            E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-cache-admission", {
                pluginName: opts.pluginName,
                key,
                cacheDir,
                binaryPath,
                outcome: "held-binary",
            });
            touchCacheEntry(cacheDir);
            return { binary: binaryPath, workspaceEnvironment };
        }
        node_fs_1.default.mkdirSync(cacheDir, { recursive: true });
        const label = opts.label ?? "source plugin";
        const quiet = opts.quiet === true;
        let compiled = false;
        const built = buildUnderPluginLock(cacheDir, binaryPath, {
            label,
            pluginName: opts.pluginName,
            quiet,
        }, () => requireBuildEnvironment(environmentWitness, opts.pluginName, "lock-adoption"), (captureDirectory) => {
            OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
            compiled = true;
            E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-cache-admission", {
                pluginName: opts.pluginName,
                key,
                cacheDir,
                binaryPath,
                outcome: "compile-owned",
            });
            // GC owns the same key lease before deleting a binary entry. It may have
            // removed this directory before acquisition, so recreate and validate it
            // only after this build has entered its protected publication interval.
            if (managePluginCache)
                canonicalPluginCacheEntry(pluginRoot, key);
            else
                node_fs_1.default.mkdirSync(cacheDir, { recursive: true });
            return compileSourcePlugin({
                binaryPath,
                projectRoot: opts.baseDir,
                cacheDir,
                captureDirectory,
                contributors,
                packageOwnership: opts.packageOwnership,
                dir,
                entry,
                env,
                environmentWitness,
                goBinary,
                goModReader,
                normalizeGoToolPermissions: compiler.bundled,
                key,
                keyedDigests: sourceDigests,
                label,
                goBuildCacheRoot: paths.goBuildRoot,
                manageGoBuildCache,
                overlayDirs,
                pluginName: opts.pluginName,
                quiet,
                preparedDirectory,
                claimPreparedDirectory: () => {
                    preparedDirectory = undefined;
                },
                source,
                artifactRoot: node_path_1.default.join(paths.root, SourceBuildCacheLayout_1.SourceBuildCacheLayout.PACKAGE_ARTIFACTS_DIRNAME),
                ttscVersion: opts.ttscVersion,
            });
        });
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-cache-admission", {
            pluginName: opts.pluginName,
            key,
            cacheDir,
            binaryPath,
            outcome: compiled ? "compile-returned" : "lock-adopted",
        });
        if (managePluginCache && compiled) {
            // The pre-build daily pass cannot account for the binary this cold build
            // just published. Attempt size-policy maintenance after publication, once this
            // process has released its per-key build lock. A process that adopted a
            // binary already published adds nothing to account for; its producer ran
            // this pass. Running it on every adoption walked the whole plugin cache in
            // each warm process (samchon/ttsc#1852).
            OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
            (0, prunePluginCacheRoot_1.prunePluginCacheRoot)(pluginRoot, {
                force: true,
                protectedEntries: [cacheDir],
            });
        }
        return { binary: built, workspaceEnvironment };
    }
    catch (error) {
        taskFailure = { error };
        throw error;
    }
    finally {
        if (preparedDirectory !== undefined)
            releaseSourceWorkspace(preparedDirectory, taskFailure);
    }
}
/**
 * A rejected toolchain epoch whose owned build can be attempted again only
 * after cleanup. Other failures never acquire this retry authority.
 *
 * The subtype separates strict witness failure from source, native compiler and
 * filesystem failures. It does not authorize reuse of changed output; cleanup
 * can revoke retry permission without replacing the original error. Native
 * observation remains with witness and cleanup owners, and the build owner
 * chooses the bounded algorithm and owns this call-local error.
 */
class PluginBuildEnvironmentChangedError extends Error {
    /** A cleanup failure revokes permission to start another epoch. */
    retryable = true;
}
function pluginBuildEnvironmentChanged(pluginName) {
    return new PluginBuildEnvironmentChangedError(`ttsc: the Go toolchain of plugin "${pluginName}" changed while it ` +
        `was being built, so the binary was not cached under the key of its ` +
        `earlier toolchain. Build again once the change is complete.`);
}
/**
 * Throw when the build's toolchain moved. `settled` shares native observations
 * taken since the last reading of the toolchain; omit it after a reading.
 */
function requireBuildEnvironment(witness, pluginName, observation, settled) {
    if (!PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.holds(witness, observation, settled))
        throw pluginBuildEnvironmentChanged(pluginName);
}
const CONTRIBUTIONS_FILE_NAME = "ttsc_contributions.go";
const CONTRIB_DIRNAME = "contrib";
/** Prepare the actual generated Go workspace before its environment is read. */
function prepareSourceWorkspace(opts, scratchDir) {
    SourcePluginWorkspace_1.SourcePluginWorkspace.materialize(opts.dir, scratchDir);
    requireKeyedSource(opts.dir, scratchDir, opts.keyedDigests, opts.pluginName);
    const replacements = (0, pluginModuleReplaceDirectories_1.pluginModuleReplaceDirectories)(opts.dir, opts.env, opts.goBinary, opts.goModReader);
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    // Every source the build would otherwise read in place, an overlay and
    // each replace target outside the module, is copied and proven against the
    // key before Go reads it, as the module and its contributors are: a check
    // after the build cannot tell a source that held still from one that
    // changed and changed back while Go was reading it.
    const external = snapshotExternalSources(scratchDir, [
        ...opts.overlayDirs,
        ...replacements.map((replacement) => replacement.directory),
    ], opts.keyedDigests, opts.pluginName);
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    anchorReplaceDirectories(replacements.map((replacement) => ({
        ...replacement,
        directory: external.get(node_path_1.default.resolve(replacement.directory)),
    })), scratchDir, opts.goBinary, opts.env, opts.projectRoot);
    const goModReader = opts.goModReader;
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    if (opts.contributors.length > 0) {
        mergeContributors({
            contributors: opts.contributors,
            entry: opts.entry,
            goModReader,
            keyedDigests: opts.keyedDigests,
            pluginName: opts.pluginName,
            scratchDir,
        });
    }
    // The compiler source the project declared is admitted as the copy the
    // build compiles, never as the directory the variable names.
    const compilerSource = SourcePluginWorkspace_1.SourcePluginWorkspace.compilerSource(opts.env);
    SourcePluginWorkspace_1.SourcePluginWorkspace.writeGoWork(scratchDir, opts.overlayDirs.map((directory) => external.get(node_path_1.default.resolve(directory))), opts.goBinary, opts.pluginName, opts.env, goModReader, compilerSource === undefined ? undefined : external.get(compilerSource), opts.projectRoot);
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
}
/** Run the actual `go build` and publish the binary; assumes the lock is held. */
function compileSourcePlugin(opts) {
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    if (!opts.quiet) {
        const extra = opts.contributors.length === 0
            ? ""
            : ` + ${opts.contributors.length} contributor(s): ${opts.contributors
                .map((c) => c.name)
                .join(", ")}`;
        process.stderr.write(`ttsc: building ${opts.label} "${opts.pluginName}" from ${opts.source}${extra} ` +
            `(a cold Go cache can take several minutes) ` +
            `See https://ttsc.dev/docs/ttsc/compile#plugin-cache to persist it across builds.\n`);
    }
    const scratchDir = opts.preparedDirectory ??
        (0, createProjectTempDirectory_1.createProjectTempDirectory)(`ttsc-plugin-${opts.key}-`, opts.projectRoot, [
            opts.dir,
            ...opts.overlayDirs,
            ...opts.contributors.map((input) => input.source),
        ]);
    let taskFailure;
    try {
        opts.claimPreparedDirectory?.();
        SourceNativeRetirement_1.SourceNativeRetirement.register({
            fenceRoot: scratchDir,
            retainedPaths: [scratchDir],
        });
        SourceNativeRetirement_1.SourceNativeRetirement.register({
            fenceRoot: opts.cacheDir,
            retainedPaths: [opts.cacheDir],
        });
        SourceNativeRetirement_1.SourceNativeRetirement.register({
            fenceRoot: PluginBuildLockProtocol_1.PluginBuildLockProtocol.pluginBuildLockProtocolDir(`${opts.cacheDir}.lock`),
            retainedPaths: [scratchDir, opts.cacheDir, opts.goBuildCacheRoot],
        });
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        if (opts.preparedDirectory === undefined)
            prepareSourceWorkspace(opts, scratchDir);
        const scratchBinaryName = process.platform === "win32" ? ".ttsc-plugin.exe" : ".ttsc-plugin";
        let attemptedGoBuildCacheRoot;
        let publisherRecording = null;
        try {
            (0, withGoBuildCacheLease_1.withGoBuildCacheLease)(opts.goBuildCacheRoot, opts.manageGoBuildCache, (goBuildCacheRoot) => {
                OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
                attemptedGoBuildCacheRoot = goBuildCacheRoot;
                requireBuildEnvironment(opts.environmentWitness, opts.pluginName, "go-starting");
                if (process.env.TTSC_E2E_TRACE) {
                    E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-environment-go-starting", {
                        pluginName: opts.pluginName,
                        goBinary: opts.goBinary,
                        unchanged: true,
                    });
                }
                if (opts.packageOwnership !== undefined) {
                    const observations = NativeSourcePackages_1.NativeSourcePackages.read({
                        cwd: scratchDir,
                        entries: opts.packageOwnership.map((input) => input.entry),
                        env: GoSourceInputs_1.GoSourceInputs.goBuildEnv(opts.goBinary, goBuildCacheRoot, opts.env),
                        goBinary: opts.goBinary,
                        pluginName: opts.pluginName,
                        projectRoot: opts.projectRoot,
                    });
                    opts.packageOwnership.forEach((input, index) => {
                        NativeSourcePackages_1.NativeSourcePackages.kind(observations[index], `${opts.pluginName} ${input.entry}`, input.kind);
                    });
                }
                const recording = SourcePackageArtifacts_1.SourcePackageArtifacts.record({
                    cwd: scratchDir,
                    entry: opts.entry,
                    env: GoSourceInputs_1.GoSourceInputs.goBuildEnv(opts.goBinary, goBuildCacheRoot, opts.env),
                    goBinary: opts.goBinary,
                    key: opts.key,
                    pluginName: opts.pluginName,
                    projectRoot: opts.projectRoot,
                    ttscVersion: opts.ttscVersion,
                });
                publisherRecording = recording;
                const artifacts = recording === null
                    ? SourcePackageArtifacts_1.SourcePackageArtifacts.prepare({
                        artifactRoot: opts.artifactRoot,
                        cwd: scratchDir,
                        entry: opts.entry,
                        env: GoSourceInputs_1.GoSourceInputs.goBuildEnv(opts.goBinary, goBuildCacheRoot, opts.env),
                        goBinary: opts.goBinary,
                        pluginName: opts.pluginName,
                        quiet: opts.quiet,
                        ttscVersion: opts.ttscVersion,
                    })
                    : null;
                try {
                    runGoBuild(scratchDir, opts.entry, scratchBinaryName, opts.pluginName, opts.goBinary, goBuildCacheRoot, recording?.env ?? artifacts.env, opts.normalizeGoToolPermissions, opts.captureDirectory, opts.projectRoot, recording?.actionGraph);
                }
                finally {
                    if (artifacts !== null)
                        SourcePackageArtifacts_1.SourcePackageArtifacts.reportUsage(artifacts, opts.pluginName, opts.quiet);
                }
                OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
                if (process.env.TTSC_E2E_TRACE) {
                    E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-environment-go-returned", {
                        pluginName: opts.pluginName,
                        goBinary: opts.goBinary,
                        unchanged: PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.holds(opts.environmentWitness, "go-returned"),
                    });
                }
            });
        }
        finally {
            if (!OwnedSynchronousProcess_1.OwnedSynchronousProcess.cancelled() &&
                SourceNativeRetirement_1.SourceNativeRetirement.canRelease() &&
                opts.manageGoBuildCache &&
                attemptedGoBuildCacheRoot !== undefined) {
                // The daily pre-build pass cannot see objects the build is about to
                // add, including objects left behind by a failed compile. Enforce the
                // size policy after every actual cold-build attempt so churn cannot
                // grow the cache unchecked behind a fresh daily marker. Cancellation
                // still releases the lease and scratch, but admits no new maintenance.
                (0, pruneGoBuildCacheRoot_1.pruneGoBuildCacheRoot)(attemptedGoBuildCacheRoot, { force: true });
                (0, prunePackageArtifactRoot_1.prunePackageArtifactRoot)(attemptedGoBuildCacheRoot, opts.artifactRoot);
            }
        }
        // The toolchain was read for the key before the lock wait and the build,
        // and Go ran it by path. Every path the key's environment read must still
        // hold the metadata it was read with, or the binary may be another
        // toolchain's. Change time also detects reverted writes when native
        // metadata distinguishes those edits; the witness
        // documents that premise rather than certifying a second byte comparison.
        if (!PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.holds(opts.environmentWitness, "publication")) {
            E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-environment-publication-refused", {
                pluginName: opts.pluginName,
                goBinary: opts.goBinary,
                GOTOOLCHAIN: opts.env?.GOTOOLCHAIN,
                GOROOT: opts.env?.GOROOT,
                GOENV: opts.env?.GOENV,
                GOFLAGS: opts.env?.GOFLAGS,
                CGO_ENABLED: opts.env?.CGO_ENABLED,
                CC: opts.env?.CC,
                CXX: opts.env?.CXX,
            });
            throw pluginBuildEnvironmentChanged(opts.pluginName);
        }
        if (publisherRecording !== null)
            SourcePackageArtifacts_1.SourcePackageArtifacts.seal(publisherRecording);
        const builtBinary = node_path_1.default.join(scratchDir, scratchBinaryName);
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        publishBuiltBinary(builtBinary, opts.binaryPath);
        touchCacheEntry(opts.cacheDir);
        return opts.binaryPath;
    }
    catch (error) {
        taskFailure = { error };
        throw error;
    }
    finally {
        releaseSourceWorkspace(scratchDir, taskFailure, opts.cacheDir);
    }
}
/** Remove an owned workspace only after native retirement authorizes release. */
function releaseSourceWorkspace(scratchDir, taskFailure, cacheDir) {
    SourceNativeRetirement_1.SourceNativeRetirement.releaseResource(scratchDir, () => {
        node_fs_1.default.rmSync(scratchDir, {
            recursive: true,
            force: true,
            maxRetries: 10,
            retryDelay: 100,
        });
        if (cacheDir !== undefined)
            SourceNativeRetirement_1.SourceNativeRetirement.forget(cacheDir);
    }, taskFailure);
}
/**
 * Build a source plugin while holding an exclusive cross-process lock for its
 * cache key, so concurrent fan-out (parallel suites, a benchmark, a worker
 * pool) shares a successful publication instead of building once per process. A
 * discarded transaction can rebuild under the same content key after a fresh
 * reading; the lock serializes each attempt rather than promising one build for
 * the key's entire lifetime.
 *
 * `<cacheDir>.lock.v3` is a persistent coordination directory. The adjacent
 * legacy `.lock` and older `.lock.v2` paths are separate namespaces: an old
 * holder or reclaimer cannot remove a v3 successor. A contender writes a
 * non-empty candidate and atomically renames it to `current`; only one rename
 * wins. The winner builds and publishes while every loser polls and reuses the
 * resulting binary. A loser distinguishes two ways a generation stops
 * blocking:
 *
 * - `released`: the holder retired `current` itself — it published, or its build
 *   threw and its `finally` freed the key. The loser simply retries the
 *   ordinary acquisition; nothing is stale and nothing is reported.
 * - `abandoned`: `current` still exists but its qualified same-host owner is
 *   provably absent. Unknown metadata is inconclusive regardless of its age.
 *   Only an actual abandonment observation permits retirement of that
 *   generation. One monotonic admission budget covers every retry; expiration
 *   throws without retiring a live or inconclusive owner.
 *
 * Retired generations remain as non-empty tombstones while their holder or
 * registered observers may still use the corresponding lease/fence. Release and
 * reclaim both rename `current` to the observed generation's deterministic
 * tombstone path. Once generation A is retired, a stale observer or old
 * finalizer for A cannot rename successor B there because replacing the
 * non-empty tombstone fails atomically. Pruning must prove the holder and every
 * recorded observer gone before removing that history. The persistent root
 * itself is retained, and `publishBuiltBinary`'s atomic rename remains defense
 * in depth.
 */
function buildUnderPluginLock(cacheDir, binaryPath, lockInfo, validateAdoption, build) {
    const lockDir = `${cacheDir}.lock`;
    const retirementRoot = PluginBuildLockProtocol_1.PluginBuildLockProtocol.pluginBuildLockProtocolDir(lockDir);
    const idle = { lastProgressAt: performance.now() };
    for (;;) {
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        SourceNativeRetirement_1.SourceNativeRetirement.assertAvailable(retirementRoot);
        if (!SourceNativeRetirement_1.SourceNativeRetirement.isProtected(retirementRoot) &&
            node_fs_1.default.existsSync(binaryPath) &&
            PluginBinaryUse_1.PluginBinaryUse.holds(cacheDir)) {
            validateAdoption();
            OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
            touchCacheEntry(cacheDir);
            return binaryPath;
        }
        const remaining = PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_WAIT_MS -
            (performance.now() - idle.lastProgressAt);
        if (remaining <= 0) {
            throw new Error(`ttsc: timed out waiting for ${lockInfo.label} "${lockInfo.pluginName}" ` +
                `at ${lockDir}; no active generation was retired` +
                (SourceNativeRetirement_1.SourceNativeRetirement.describeProtection(retirementRoot) ?? ""));
        }
        let lease;
        // Registration must serialize with the public collector even when its
        // scheduling is caller-managed. A failed ownership primitive cannot
        // safely return a pathname that another collector may remove.
        lease = (0, acquirePluginBuildLock_1.acquirePluginBuildLock)(lockDir);
        if (lease === null) {
            const waited = (0, waitForPluginBinary_1.waitForPluginBinary)({
                binaryPath,
                lockDir,
                lockInfo,
                idle,
                timeoutMs: PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_WAIT_MS,
            });
            if (waited.outcome === "published") {
                // Publication is not reader admission: reacquire the key to register
                // this consumer before returning the shared executable pathname.
                OwnedSynchronousProcess_1.OwnedSynchronousProcess.sleep(Math.min(10, remaining));
                continue;
            }
            if (waited.outcome === "abandoned") {
                // Retire only the generation that produced this observation. Losing
                // the rename race means another waiter (or the holder's normal
                // finalizer) already made progress, so do not report a stale result as
                // an abandonment.
                if ((0, reclaimPluginBuildLock_1.reclaimPluginBuildLock)(lockDir, waited.fence)) {
                    reportPluginLockSteal(lockDir, binaryPath, lockInfo, waited.reason);
                }
            }
            // "released" needs no repair: the holder freed the key normally (its
            // build published or failed), so retry the ordinary atomic acquisition.
            // Reporting a steal or force-removing the path here would misclassify a
            // routine handoff as abandonment.
            continue;
        }
        const held = lease;
        let buildFailure;
        return (0, runHoldingLock_1.runHoldingLock)(() => {
            try {
                OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
                // Re-check under the lock: a previous holder may have just published.
                if (node_fs_1.default.existsSync(binaryPath)) {
                    validateAdoption();
                    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
                    PluginBinaryUse_1.PluginBinaryUse.retain(cacheDir);
                    touchCacheEntry(cacheDir);
                    return binaryPath;
                }
                const binary = build(node_path_1.default.join(retirementRoot, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_CURRENT_DIR, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_CAPTURE_DIR));
                OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
                PluginBinaryUse_1.PluginBinaryUse.retain(cacheDir);
                return binary;
            }
            catch (error) {
                buildFailure = error;
                throw error;
            }
        }, () => (0, releasePluginBuildLock_1.releasePluginBuildLock)(lockDir, held), (error) => {
            if (buildFailure instanceof PluginBuildEnvironmentChangedError)
                buildFailure.retryable = false;
            reportPluginLockRelease(lockDir, lockInfo, error);
        });
    }
}
function reportPluginLockRelease(lockDir, lockInfo, error) {
    process.stderr.write(`ttsc: could not finish cleanup for the ${lockInfo.label} "${lockInfo.pluginName}" ` +
        `cache lock at ${lockDir} (${error instanceof Error ? error.message : String(error)}); ` +
        `unconfirmed ownership or completion may defer later cache work\n`);
}
function reportPluginLockSteal(lockDir, binaryPath, lockInfo, reason) {
    if (lockInfo.quiet)
        return;
    process.stderr.write(`ttsc: reclaiming abandoned ${lockInfo.label} "${lockInfo.pluginName}" ` +
        `cache lock at ${lockDir}; binary=${binaryPath} (${reason})\n`);
}
/**
 * Copy every contributor's Go source into a sub-package of the host module and
 * synthesize a blank-import file alongside the host's entry package so each
 * contributor's `init()` runs before `main`.
 *
 * - Sources land at `<scratch>/<CONTRIB_DIRNAME>/<name>/` (recursive copy with
 *   the same pruning rules used for the host source).
 * - The entry directory receives `<CONTRIBUTIONS_FILE_NAME>` containing one
 *   blank-import per contributor. The host's module path is read from the
 *   materialized go.mod, so the import path is always correct for the host
 *   plugin's actual module declaration.
 * - Contributors that ship their own `go.mod` are rejected — the design relies on
 *   the contributor living inside the host's module so that workspace overlay
 *   rules and the host's dependency declarations govern module resolution. This
 *   is a module-ownership rule, not a sandbox preventing arbitrary imports or
 *   proving dependency content from the manifest alone.
 */
function mergeContributors(opts) {
    const hostModulePath = opts.goModReader.read(opts.scratchDir).modulePath;
    if (hostModulePath === null || hostModulePath === "") {
        throw new Error(`ttsc: plugin "${opts.pluginName}" cannot accept contributors because its module ` +
            `root has no resolvable go.mod module path`);
    }
    const contribRoot = node_path_1.default.join(opts.scratchDir, CONTRIB_DIRNAME);
    // Refuse to merge when the host plugin's own source already owns a
    // `contrib/` directory. We'd otherwise silently merge contributor
    // files into a pre-populated host package and ship a hybrid binary
    // whose contents nobody declared. Loud failure is the only safe
    // option — the host plugin must rename its directory or the
    // contributor system must use a different sub-package root.
    if (node_fs_1.default.existsSync(contribRoot)) {
        throw new Error(`ttsc: plugin "${opts.pluginName}" already ships a ${CONTRIB_DIRNAME}/ directory in its source; ` +
            `contributor merge would silently overwrite. Rename the host plugin's directory to a different name.`);
    }
    node_fs_1.default.mkdirSync(contribRoot, { recursive: true });
    // Sort contributors by name so the synthesized `ttsc_contributions.go`
    // emits blank imports in a deterministic order independent of
    // declaration order. The cache key is already sort-stable
    // (`computeCacheKey` sorts contributors by name), so without this
    // matching sort the SAME cache key could correspond to two distinct
    // binaries whose `init()` sequence across contributors differs by
    // import order.
    const sortedContributors = [...opts.contributors].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    const imports = [];
    for (const contributor of sortedContributors) {
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        SourcePluginAdmission_1.SourcePluginAdmission.requireContributorPackage(opts.pluginName, contributor);
        const target = node_path_1.default.join(contribRoot, contributor.name);
        if (node_fs_1.default.existsSync(target)) {
            // Defensive: validatePluginContributors already rejects duplicate
            // names, and the contribRoot-existence guard above blocks the
            // host plugin from pre-shipping a `contrib/` directory. Reaching
            // this branch implies an upstream contract break. Fail loud
            // rather than overwrite.
            throw new Error(`ttsc: plugin "${opts.pluginName}" contributor "${contributor.name}" target ${target} already exists; ` +
                `contributor names must be unique within one plugin build`);
        }
        SourcePluginWorkspace_1.SourcePluginWorkspace.materialize(contributor.source, target);
        requireKeyedSource(contributor.source, target, opts.keyedDigests, opts.pluginName);
        imports.push(`${hostModulePath}/${CONTRIB_DIRNAME}/${contributor.name}`);
    }
    const entryDir = node_path_1.default.resolve(opts.scratchDir, opts.entry);
    node_fs_1.default.mkdirSync(entryDir, { recursive: true });
    const contributionsPath = node_path_1.default.join(entryDir, CONTRIBUTIONS_FILE_NAME);
    // Same reasoning as the contribRoot guard: when entry resolves to the
    // module root (`entry === "."`), entryDir == scratchDir and a
    // pre-existing `ttsc_contributions.go` from the host plugin's own
    // source would be silently overwritten by the generator below.
    if (node_fs_1.default.existsSync(contributionsPath)) {
        throw new Error(`ttsc: plugin "${opts.pluginName}" already ships ${CONTRIBUTIONS_FILE_NAME} in its entry package; ` +
            `that filename is reserved for the contributor blank-import generator. Rename the host's file.`);
    }
    writeContributionsFile(contributionsPath, imports);
}
function writeContributionsFile(filePath, imports) {
    const importLines = imports
        .map((spec) => `\t_ ${JSON.stringify(spec)}`)
        .join("\n");
    const body = `// Code generated by ttsc — DO NOT EDIT.
//
// This file is synthesized by ttsc's plugin builder when the host plugin
// descriptor declares "contributors". The blank imports below pull each
// contributor sub-package into the build so its init() runs before main.

package main

import (
${importLines}
)
`;
    node_fs_1.default.writeFileSync(filePath, body, "utf8");
}
function publishBuiltBinary(builtBinary, binaryPath) {
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    const pending = `${binaryPath}.${process.pid}.${Date.now()}-${Math.random()
        .toString(16)
        .slice(2)}.tmp`;
    try {
        node_fs_1.default.copyFileSync(builtBinary, pending);
        if (process.platform !== "win32") {
            node_fs_1.default.chmodSync(pending, 0o755);
        }
        try {
            OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
            node_fs_1.default.renameSync(pending, binaryPath);
        }
        catch (error) {
            const code = error.code;
            if ((code === "EEXIST" || code === "EPERM" || code === "EACCES") &&
                node_fs_1.default.existsSync(binaryPath)) {
                return;
            }
            throw error;
        }
    }
    finally {
        // Copy and permission failures can leave the same pending entry as a
        // failed rename. Cleanup is best-effort so it preserves the build error.
        try {
            node_fs_1.default.rmSync(pending, { force: true });
        }
        catch { }
        // Best-effort sweep of any leftover `.tmp` siblings from a prior
        // crash between copyFileSync and renameSync. Same-directory pending
        // names guarantee the rename stays a same-filesystem atomic op, so
        // we accept the GC cost rather than move pending files to os.tmpdir.
        pruneOrphanPendingBinaries(binaryPath);
    }
}
function pruneOrphanPendingBinaries(binaryPath) {
    // Only sweep pending files owned by THIS process. Concurrent ttsc
    // invocations (two `ttsc --watch` shells against the same project)
    // may have their own `<binary>.<their-pid>.*.tmp` mid-flight, and
    // deleting them would race their renameSync into ENOENT.
    try {
        const dir = node_path_1.default.dirname(binaryPath);
        const prefix = `${node_path_1.default.basename(binaryPath)}.${process.pid}.`;
        for (const name of node_fs_1.default.readdirSync(dir)) {
            if (name.startsWith(prefix) && name.endsWith(".tmp")) {
                node_fs_1.default.rmSync(node_path_1.default.join(dir, name), { force: true });
            }
        }
    }
    catch {
        // Best-effort; never mask the underlying publish outcome.
    }
}
function resolveSourceBuildTarget(opts) {
    const source = node_path_1.default.isAbsolute(opts.source)
        ? opts.source
        : node_path_1.default.resolve(opts.baseDir, opts.source);
    if (!node_fs_1.default.existsSync(source)) {
        throw new Error(`ttsc: plugin "${opts.pluginName}" source does not exist: ${source}`);
    }
    const { entry, moduleRoot } = (0, resolvePluginGoModule_1.resolvePluginGoModule)(source, opts.pluginName);
    return { dir: moduleRoot, entry, source };
}
/**
 * The path, below a build's scratch directory, of the tree holding its copies
 * of the sources outside the module.
 */
const EXTERNAL_SOURCES_DIRECTORY = node_path_1.default.join(".ttsc", "external");
/**
 * Copy each source directory outside the module into the scratch directory and
 * prove the copy against the key's digest, returning each copy by the directory
 * it was taken from.
 *
 * The copies translate each volume's common source ancestor below one root,
 * omitting unrelated absolute ancestry that can exceed a native cwd limit.
 * Uniform translation preserves relative paths between two of them, such as a
 * driver's `replace` of the shims beside it, still names the copy of what it
 * named. A directory below another is copied with it and again on its own path,
 * which is the same place.
 */
function snapshotExternalSources(scratchDir, directories, keyedDigests, pluginName) {
    const root = node_path_1.default.join(scratchDir, EXTERNAL_SOURCES_DIRECTORY);
    const copies = (0, createExternalSourceSnapshotLayout_1.createExternalSourceSnapshotLayout)(root, directories);
    for (const [directory, copy] of copies) {
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        SourcePluginWorkspace_1.SourcePluginWorkspace.materialize(directory, copy);
        requireKeyedSource(directory, copy, keyedDigests, pluginName);
    }
    return copies;
}
/**
 * Point every `replace` target outside the module at the build's copy of it.
 *
 * The build runs in a scratch copy of the module, where `../dep` names a
 * sibling of the copy instead of the module's sibling that `go build` in the
 * module compiles, and an absolute target would be read in place. The copy's
 * `go.mod` is rewritten to the absolute directory of the proven copy through
 * `go mod edit`, Go's own editor of the file. A target inside the module moved
 * with the copy and is left as it is.
 */
function anchorReplaceDirectories(replacements, scratchDir, goBinary, env, projectRoot) {
    for (const replacement of replacements) {
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        const old = replacement.version === undefined
            ? replacement.modulePath
            : `${replacement.modulePath}@${replacement.version}`;
        const result = (0, spawnGoTool_1.spawnGoTool)(goBinary, ["mod", "edit", `-replace=${old}=${replacement.directory}`], {
            cwd: scratchDir,
            projectRoot,
            encoding: "utf8",
            env: GoSourceInputs_1.GoSourceInputs.goBuildEnv(goBinary, undefined, env),
            windowsHide: true,
        });
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        if (result.error !== undefined || result.status !== 0)
            throw new Error(`ttsc: anchoring the replacement of ${old} failed: ${result.error?.message ?? (result.stderr || result.stdout)}`);
    }
}
/**
 * Require the sources a build compiled to be the ones its key digested.
 *
 * The key reads each source directory before the build, which copies the module
 * and its contributors after any wait for the build lock and snapshots overlays
 * and outside replace targets before Go starts. A source edited in between is
 * built into the binary, which would then be published, permanently, under the
 * key of the state before the edit, and served once the source returned to it.
 * The copy is digested by the rule the key used (`pluginSourceDigest`), and a
 * difference publishes nothing.
 *
 * @param source The directory the key covers.
 * @param compiled What the build compiled from it: its copy, or itself.
 * @throws When the two differ, naming the directory.
 */
function requireKeyedSource(source, compiled, keyedDigests, pluginName) {
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    const keyed = keyedDigests.get(node_path_1.default.resolve(source));
    if (keyed === undefined || (0, pluginSourceDigest_1.pluginSourceDigest)(compiled) === keyed)
        return;
    throw new Error(`ttsc: plugin "${pluginName}" source ${source} changed while it was being ` +
        `built, so the binary was not cached under the key of its earlier state. ` +
        `Build again once the edit is complete.`);
}
function runGoBuild(cwd, entry, binaryName, pluginName, goBinary, goBuildCacheRoot, env, normalizeGoToolPermissions, captureDirectory, projectRoot, actionGraph) {
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    (0, ensureExecutableGoToolchain_1.ensureExecutableGoToolchain)(goBinary, normalizeGoToolPermissions);
    const result = (0, spawnGoTool_1.spawnGoTool)(goBinary, [
        "build",
        ...GoSourceInputs_1.GoSourceInputs.BUILD_FLAGS,
        // The required diagnostics capture doubles as the waiter's observation of
        // actual work. Go emits a package name when it starts compiling it.
        "-v",
        ...(actionGraph ? [`-debug-actiongraph=${actionGraph}`] : []),
        "-o",
        binaryName,
        entry,
    ], {
        cwd,
        projectRoot,
        encoding: "utf8",
        env: GoSourceInputs_1.GoSourceInputs.goBuildEnv(goBinary, goBuildCacheRoot, env),
        windowsHide: true,
    }, captureDirectory);
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    if (result.error) {
        throw new Error(SourcePluginWorkspace_1.SourcePluginWorkspace.goSpawnFailureMessage(`building plugin "${pluginName}"`, pluginName, goBinary, cwd, result.error));
    }
    if (result.status !== 0) {
        throw new Error(`ttsc: building plugin "${pluginName}" via "go build" failed:\n${result.stderr || result.stdout}`);
    }
}
function runGoModDownload(cwd, pluginName, goBinary, env, projectRoot) {
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    const result = (0, spawnGoTool_1.spawnGoTool)(goBinary, ["mod", "download"], {
        cwd,
        encoding: "utf8",
        env: GoSourceInputs_1.GoSourceInputs.goBuildEnv(goBinary, undefined, env),
        projectRoot,
        windowsHide: true,
    });
    OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
    if (result.error) {
        throw new Error(SourcePluginWorkspace_1.SourcePluginWorkspace.goSpawnFailureMessage(`downloading the modules of plugin "${pluginName}"`, pluginName, goBinary, cwd, result.error));
    }
    if (result.status !== 0) {
        throw new Error(`ttsc: downloading the modules of plugin "${pluginName}" via "go mod download" failed:\n${result.stderr || result.stdout}`);
    }
}
/** Report whether this invocation owns and automatically maintains both caches. */
function shouldManageSourceBuildCaches(paths, cacheDir, env) {
    return (!cacheDir && !env.TTSC_CACHE_DIR && paths.goBuildRootSource === "ttsc-cache");
}
function touchCacheEntry(cacheDir) {
    try {
        node_fs_1.default.mkdirSync(cacheDir, { recursive: true });
        SourceBuildCacheLayout_1.SourceBuildCacheLayout.replaceCacheMetadataFile(node_path_1.default.join(cacheDir, SourceBuildCacheLayout_1.SourceBuildCacheLayout.CACHE_LAST_USED_FILE), `${Date.now()}\n`);
    }
    catch {
        // Cache hits must not fail because metadata touch failed.
    }
}
/** Create one content-addressed cache entry without following a leaf alias. */
function canonicalPluginCacheEntry(root, key) {
    const directory = node_path_1.default.join(root, key);
    node_fs_1.default.mkdirSync(directory, { recursive: true });
    const stats = node_fs_1.default.lstatSync(directory);
    if (!stats.isDirectory() || stats.isSymbolicLink()) {
        throw new Error(`ttsc: unsafe plugin cache entry: ${directory}`);
    }
    const physicalDirectory = node_fs_1.default.realpathSync.native(directory);
    if (node_path_1.default.dirname(physicalDirectory) !== root) {
        throw new Error(`ttsc: plugin cache entry escaped its root: ${directory}`);
    }
    return physicalDirectory;
}
//# sourceMappingURL=buildSourcePlugin.js.map