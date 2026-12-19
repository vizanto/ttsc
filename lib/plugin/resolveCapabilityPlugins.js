"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCapabilityPlugins = resolveCapabilityPlugins;
exports.resolveCapabilityPluginResolution = resolveCapabilityPluginResolution;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const createNativeProjectContextJson_1 = require("../compiler/internal/project/createNativeProjectContextJson");
const projectConsumerRoots_1 = require("../compiler/internal/project/projectConsumerRoots");
const resolveProjectIdentity_1 = require("../compiler/internal/project/resolveProjectIdentity");
const resolveBinary_1 = require("../compiler/internal/resolveBinary");
const SidecarEnvironment_1 = require("../compiler/internal/sharedHost/SidecarEnvironment");
const ConfigJsonText_1 = require("../internal/ConfigJsonText");
const E2ETrace_1 = require("../internal/E2ETrace");
const OwnedSynchronousProcess_1 = require("../internal/OwnedSynchronousProcess");
const TrustedNodeOptions_1 = require("../internal/TrustedNodeOptions");
const javascriptRuntimeCapabilities_1 = require("../internal/javascriptRuntimeCapabilities");
const CapabilityPluginResult_1 = require("./internal/CapabilityPluginResult");
const CapabilityResolutionFormat_1 = require("./internal/CapabilityResolutionFormat");
const loadProjectPlugins_1 = require("./internal/load/loadProjectPlugins");
const readCapabilityResolution_1 = require("./internal/readCapabilityResolution");
const PluginContentIdentities_1 = require("./internal/source/PluginContentIdentities");
const writeCapabilityResolution_1 = require("./internal/writeCapabilityResolution");
/**
 * The built sidecars of a project's configured plugins that declare one
 * capability.
 *
 * This is the seam a consumer outside the compiler uses to ask a plugin a
 * question the plugin declared it can answer. `ttscserver` asks for
 * `capabilities.lsp` from inside the launcher; a separate tool — `@ttsc/graph`,
 * an editor integration, a script — reaches the same answer here without
 * reimplementing plugin discovery, descriptor evaluation, and the Go source
 * build cache.
 *
 * It is contributor-agnostic by construction: the caller names a capability,
 * not a package. A project that configures no plugin, or none declaring that
 * capability, gets an empty array — which is an answer, not a failure, and is
 * the common case.
 *
 * Building a plugin is not free the first time. The Go source build is cached
 * by content. A warm query still observes runtime authority, recorded host
 * inputs, source/build state and binary presence; it can avoid descriptor
 * evaluation and rebuilding without reducing all work to one lookup.
 *
 * @param options.capability - Capability flag the plugin descriptor must
 *   declare.
 * @param options.cwd - Project root. Defaults to the current directory.
 * @param options.tsconfig - Project tsconfig path, relative to `cwd`.
 * @returns One entry per declaring plugin, in configured plugin order.
 * @evidence contracts/common.md#principled-implementation The compatibility API returns declaring sidecars from the shared capability-resolution owner; callers needing reusable empty-result proof use the richer resolution API.
 * @evidence contracts/common.md#clear-and-simple-design One wrapper preserves the established array result without duplicating discovery, evaluation or build policy.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Empty degraded results remain the legacy contract, but are not advertised as evidence of absence; capability selection does not route by package name.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc explains full discovery/build ownership, configured order and capability meaning, with separated paragraphs/tags following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native invocation paths and sidecar identity remain with the owning resolver; this wrapper introduces no path parsing or shell invocation.
 * @evidence contracts/performance.md#efficient-algorithms The wrapper delegates the full runtime/cache/discovery/build work to the owning resolver, then copies selected entry references in O(selected plugins). Its additional copy cost does not bound the delegated native/hash/serialization work.
 * @evidence contracts/performance.md#reuse-equivalent-work The owning resolver applies the persistent answer's recorded authority and input premises; this wrapper adds no independent cache and discards the richer validity query, so the returned array alone does not certify later freshness.
 *
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The wrapper returns caller-owned data and acquires no persistent process or retained result population.
 */
function resolveCapabilityPlugins(options) {
    return [...resolveCapabilityPluginResolution(options).plugins];
}
/**
 * Resolve a capability with an owning freshness query, including empty answers.
 *
 * A missing native tool and errors inside the plugin-load/answer-publication
 * try block yield an unavailable result whose freshness is always false.
 * Initial path, authority/cache lookup and tool resolution precede that catch;
 * their exceptions are not converted there. A successful lookup is reusable
 * only while the recorded discovery and evaluation premises remain current. The
 * query never re-evaluates a descriptor or builds a plugin.
 *
 * Unrecorded descriptor reads, module-based config inheritance, indirect
 * runtime authority and failed persistence can leave a successful lookup
 * without reusable proof. Its query then returns false; successful discovery is
 * distinct from permission to reuse. The private opt-in trace reports computed
 * eligibility and publication branches; it adds no authority probe and is not
 * itself a freshness proof.
 *
 * @evidence contracts/common.md#principled-implementation Successful selection preserves the complete configured manifest and opt-in context; missing tools and caught load/publication failures produce degraded results. Dependent reuse requires the recorded input/build projections and authority checks, subject to producer declarations and sequential observation limits.
 * @evidence contracts/common.md#clear-and-simple-design One owner combines discovery and cache acceptance, exposing only selected plugins, outcome and an opaque validity query to downstream consumers.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unproved or unavailable empty answers are never reusable success; consumers do not reconstruct a partial resolver or bypass descriptor-read declarations.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc explains empty-answer proof, unavailable outcomes and the non-evaluating query; the result type documents consumer responsibility and closure lifetime following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native resolve and shared filesystem observers preserve actual lexical/physical identities; executable and full JSON argv payloads cross the sidecar boundary without shell composition.
 * @evidence contracts/performance.md#efficient-algorithms A valid persisted answer avoids descriptor startup and Go builds, but runtime probes, repeated executable/environment key construction, full entry JSON/host hashing, source metadata/build-environment checks and binary queries still contribute native/path/file/text costs. Freshness repeats authority and cache acceptance, then compares complete serialized entries; misses delegate full discovery/build work and selection scans all configured plugins before mapping the selected ones.
 * @evidence contracts/performance.md#reuse-equivalent-work Persistent identity includes project/product version/environment/runtime authority and recorded input/source states. Callback equality compares the accepted serialized generation after current checks; it relies on producer declarations and non-atomic observation premises, not detection of every possible external read.
 * @evidence contracts/performance.md#bound-retention-and-release-resources A reusable result's closure retains serialized proof, captured selector/path strings and authority values while selected entries carry manifest/context text; consumers own release and no independent population/byte ceiling is imposed. Discovery/proof observers own transient processes/files and their cleanup attempts, with no live evaluator intentionally retained in the result. Default disk pruning is subject to its own protection/interval/failure policy and explicit roots remain caller-owned.
 */
function resolveCapabilityPluginResolution(options) {
    const cwd = node_path_1.default.resolve(options.cwd ?? process.cwd());
    // Discovery and an explicit local tsconfig can select different files from
    // the same cwd. NUL cannot occur in a filename, so this discovery key cannot
    // collide with an explicitly supplied path.
    const tsconfig = options.tsconfig ?? DISCOVERED_CONFIG;
    const roots = capabilityConsumerRoots(cwd, tsconfig);
    return OwnedSynchronousProcess_1.OwnedSynchronousProcess.withProjectRoots(roots ?? [], () => resolveWithinProject(options, cwd, tsconfig, roots));
}
/** Preserve the selected config boundary before probing any runtime. */
function capabilityConsumerRoots(cwd, tsconfig) {
    try {
        return (0, projectConsumerRoots_1.projectConsumerRoots)((0, resolveProjectIdentity_1.resolveProjectIdentity)({
            cwd,
            tsconfig: tsconfig === DISCOVERED_CONFIG ? undefined : tsconfig,
        }));
    }
    catch {
        // Actual project loading owns invalid or missing config diagnostics.
        return undefined;
    }
}
/** Resolve using the scratch boundaries of this synchronous request. */
function resolveWithinProject(options, cwd, tsconfig, roots) {
    // WARNING (#1725): every lookup proved the runtime by streaming it, and a hit
    // proved the plugin sources and the whole GOROOT by their bytes, in each
    // process. One store of the project's plugin cache serves every proof of
    // this resolution, opened only once the runtime may be cached at all.
    const identities = capabilityRecordStore(cwd);
    const runtimeProved = roots !== undefined && capabilityRuntimeAuthorityComplete(cwd, identities);
    const authority = runtimeProved
        ? CapabilityResolutionFormat_1.CapabilityResolutionFormat.resolutionFile({
            cwd,
            tsconfig,
            identities: identities(),
        })
        : null;
    const cached = authority !== null
        ? (0, readCapabilityResolution_1.readCapabilityResolution)({
            cwd,
            file: authority,
            tsconfig,
            version,
            identities: identities(),
        })
        : null;
    E2ETrace_1.E2ETrace.capabilityResolution("lookup", {
        cwd,
        tsconfig,
        capability: options.capability,
        runtimeProved,
        authority,
        cacheHit: cached !== null,
    });
    if (cached !== null)
        return resolved(cached, options.capability, cwd, tsconfig, authority, identities);
    const binary = (0, resolveBinary_1.resolveBinary)();
    if (binary === null || binary === undefined)
        return CapabilityPluginResult_1.CapabilityPluginResult.unavailable();
    return CapabilityPluginResult_1.CapabilityPluginResult.fromTask(() => {
        const loaded = (0, loadProjectPlugins_1.loadProjectPlugins)({
            binary,
            cwd: options.cwd,
            tsconfig: options.tsconfig,
        });
        // The manifest carries every configured plugin, not only the declaring one.
        // A sidecar reads its OWN entry out of it — that entry is where its config
        // file lives — and a manifest narrowed to the caller's capability would hand
        // it a project it does not recognize, which is an empty answer rather than an
        // error. This is the same string `runBuild` passes for a check-stage plugin.
        const manifest = JSON.stringify(loaded.nativePlugins.map((plugin) => ({
            config: plugin.config,
            name: plugin.name,
            stage: plugin.stage,
        })));
        const wantsContext = loaded.nativePlugins.some((plugin) => plugin.capabilities
            ?.projectContextArgs === true);
        // The files the answer was computed from, with the proof the load took of
        // each while the descriptors evaluated. A plugin's
        // `configFile` that no descriptor read is forwarded to the native plugin
        // and deferred to its transform's own proof: the answer never read it.
        const deferred = new Set(loaded.deferredHostInputs);
        const answer = {
            discoveryManifestProjections: loaded.discoveryManifestProjections,
            hostInputHashes: loaded.hostInputHashes,
            hostInputRealpaths: loaded.hostInputRealpaths,
            hostInputs: loaded.hostInputs.filter((input) => !deferred.has(input)),
            manifest,
            // What the binaries below were keyed on, which a later read proves before
            // it hands out a path.
            pluginSources: loaded.pluginSources,
            plugins: loaded.nativePlugins.map((plugin) => ({
                binary: plugin.binary,
                capabilities: Object.fromEntries(Object.entries(plugin.capabilities ?? {}).map(([name, declared]) => [name, declared === true])),
            })),
            projectContext: wantsContext
                ? (0, createNativeProjectContextJson_1.createNativeProjectContextJson)(loaded.project)
                : null,
        };
        // A descriptor that did not declare what it read computed an answer no
        // recorded input can prove to a later call.
        let authorityUnchanged;
        const recorded = runtimeProved &&
            authority !== null &&
            (authorityUnchanged =
                CapabilityResolutionFormat_1.CapabilityResolutionFormat.resolutionFile({
                    cwd,
                    tsconfig,
                    identities: identities(),
                }) === authority) &&
            loaded.descriptorReadsDeclared &&
            loaded.discoveryInputsComplete &&
            loaded.observationsComplete !== false &&
            loaded.workspaceReplayRequired !== true
            ? (0, writeCapabilityResolution_1.writeCapabilityResolution)({
                cwd,
                tsconfig,
                version,
                expectedAuthority: authority,
                identities: identities(),
            }, answer)
            : null;
        E2ETrace_1.E2ETrace.capabilityResolution("answer", {
            cwd,
            tsconfig,
            capability: options.capability,
            runtimeProved,
            authority,
            authorityUnchanged,
            descriptorReadsDeclared: loaded.descriptorReadsDeclared,
            discoveryInputsComplete: loaded.discoveryInputsComplete,
            observationsComplete: loaded.observationsComplete,
            retainedHostInputs: answer.hostInputs.length,
            deferredHostInputs: loaded.deferredHostInputs.length,
            writeAttempted: runtimeProved &&
                authority !== null &&
                authorityUnchanged === true &&
                loaded.descriptorReadsDeclared &&
                loaded.discoveryInputsComplete &&
                loaded.observationsComplete !== false &&
                loaded.workspaceReplayRequired !== true,
            recorded: recorded !== null,
        });
        return recorded === null
            ? {
                isCurrent: () => false,
                plugins: CapabilityPluginResult_1.CapabilityPluginResult.select(answer, options.capability),
                status: "resolved",
            }
            : resolved(recorded, options.capability, cwd, tsconfig, authority, identities);
    });
}
/**
 * The record store of `cwd`'s plugin cache, opened on first use and kept for
 * the resolution and its later freshness queries, or `undefined` when none can
 * be opened. A kept store's references only grow older, which can make fewer
 * stamps separable but never more.
 */
function capabilityRecordStore(cwd) {
    let opened = false;
    let store;
    return () => {
        if (!opened) {
            opened = true;
            store = PluginContentIdentities_1.PluginContentIdentities.open({
                projectRoot: cwd,
                env: process.env,
            });
        }
        return store;
    };
}
/**
 * Whether the keyed executable is the actual sole descriptor runtime.
 *
 * A direct hook-capable Node executable selects itself for both direct and ttsx
 * evaluation. Bun, wrappers and untrusted or unobservable startup preloads
 * introduce additional authorities that this cache format does not observe, so
 * they are not reused. Trusted `--require`/`-r` preloads (`TrustedNodeOptions`)
 * are admitted and keyed by their observed `require.cache` `module.children`
 * graph digests alongside `NODE_OPTIONS` and `TTSC_CACHE_TRUSTED_PRELOADS`. The
 * caller vouches for the graph's stability during execution and for inputs
 * outside it. Native environment-name lookup preserves Windows aliases on
 * direct and worker calls. POSIX names remain case-sensitive. Private tracing
 * reports this operation's existing decision and preserves short-circuited
 * comparisons as unobserved, without repeating native queries.
 */
function capabilityRuntimeAuthorityComplete(cwd, identities) {
    if (TrustedNodeOptions_1.TrustedNodeOptions.key({ cwd, env: process.env, identities }) === null) {
        E2ETrace_1.E2ETrace.capabilityResolution("runtime-authority", {
            cwd,
            proved: false,
            reason: "node-options",
        });
        return false;
    }
    const runtime = SidecarEnvironment_1.SidecarEnvironment.read(process.env, "TTSC_NODE_BINARY") ??
        process.execPath;
    if (!node_path_1.default.isAbsolute(runtime)) {
        E2ETrace_1.E2ETrace.capabilityResolution("runtime-authority", {
            cwd,
            runtime,
            proved: false,
            reason: "relative-runtime",
        });
        return false;
    }
    try {
        let runtimeProved = false;
        const capabilities = (0, javascriptRuntimeCapabilities_1.javascriptRuntimeCapabilities)(runtime, process.env, cwd, identities(), (proved) => {
            runtimeProved = proved;
        });
        let executableMatches;
        const proved = runtimeProved &&
            !capabilities.bun &&
            capabilities.registerHooks &&
            capabilities.executable !== undefined &&
            (executableMatches =
                node_fs_1.default.realpathSync.native(capabilities.executable) ===
                    node_fs_1.default.realpathSync.native(runtime));
        E2ETrace_1.E2ETrace.capabilityResolution("runtime-authority", {
            cwd,
            runtime,
            bun: capabilities.bun,
            registerHooks: capabilities.registerHooks,
            executable: capabilities.executable,
            executableMatches,
            proved,
        });
        return proved;
    }
    catch {
        E2ETrace_1.E2ETrace.capabilityResolution("runtime-authority", {
            cwd,
            runtime,
            proved: false,
            reason: "authority-exception",
        });
        return false;
    }
}
/** A complete accepted cache generation and its owning validity query. */
function resolved(entry, capability, cwd, tsconfig, authority, identities) {
    const proof = JSON.stringify(entry);
    return {
        isCurrent: () => {
            try {
                if (authority === null)
                    return false;
                const roots = capabilityConsumerRoots(cwd, tsconfig);
                if (roots === undefined)
                    return false;
                return OwnedSynchronousProcess_1.OwnedSynchronousProcess.withProjectRoots(roots, () => {
                    if (!capabilityRuntimeAuthorityComplete(cwd, identities) ||
                        CapabilityResolutionFormat_1.CapabilityResolutionFormat.resolutionFile({
                            cwd,
                            tsconfig,
                            identities: identities(),
                        }) !== authority)
                        return false;
                    const current = (0, readCapabilityResolution_1.readCapabilityResolution)({
                        cwd,
                        file: authority,
                        tsconfig,
                        version,
                        identities: identities(),
                    });
                    return current !== null && JSON.stringify(current) === proof;
                });
            }
            catch {
                return false;
            }
        },
        plugins: CapabilityPluginResult_1.CapabilityPluginResult.select(entry, capability),
        status: "resolved",
    };
}
const DISCOVERED_CONFIG = "\0discovered";
/**
 * This build, as the resolution cache's key material.
 *
 * A ttsc upgrade can change what discovery finds — a new descriptor field, a
 * different resolution order — so an entry written by another build is not this
 * build's answer.
 */
const version = (() => {
    try {
        const manifest = ConfigJsonText_1.ConfigJsonText.parse(node_fs_1.default.readFileSync(node_path_1.default.resolve(__dirname, "..", "..", "package.json"), "utf8"));
        return typeof manifest.version === "string" ? manifest.version : "0.0.0";
    }
    catch {
        return "0.0.0";
    }
})();
//# sourceMappingURL=resolveCapabilityPlugins.js.map