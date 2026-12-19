"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.javascriptRuntimeCapabilities = javascriptRuntimeCapabilities;
const node_child_process_1 = __importDefault(require("node:child_process"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const captureProcessOutput_1 = require("../compiler/internal/captureProcessOutput");
const SidecarEnvironment_1 = require("../compiler/internal/sharedHost/SidecarEnvironment");
const PluginLoadAnswers_1 = require("../plugin/internal/source/PluginLoadAnswers");
const E2ETrace_1 = require("./E2ETrace");
const HeldTerminationSignals_1 = require("./HeldTerminationSignals");
const OwnedSynchronousProcess_1 = require("./OwnedSynchronousProcess");
const TrustedNodeOptions_1 = require("./TrustedNodeOptions");
const TtsxNodeOptions_1 = require("./TtsxNodeOptions");
const isSpawnSyncFdExhaustion_1 = require("./isSpawnSyncFdExhaustion");
const runtimeExecutableIdentity_1 = require("./runtimeExecutableIdentity");
const spawnSyncWithLowDescriptors_1 = require("./spawnSyncWithLowDescriptors");
/**
 * Probe an interpreter instead of inferring its identity from the host.
 *
 * Successful absolute candidates can be reused only while their actual bytes,
 * lexical link and physical target agree. Untrusted preloaded, relative and
 * wrapper candidates are probed anew because those inputs can select mutable
 * behavior. Trusted `--require`/`-r` preloads (`TrustedNodeOptions`) enter the
 * key by the observed `require.cache` `module.children` graph's content
 * digests, startup options and the child lookup context. The child must report
 * the same graph before the probe can publish an answer. The caller vouches for
 * stability during execution and for inputs outside that graph.
 * Cache-ineligible candidates do not acquire executable proofs used only by
 * cache lookup and publication.
 *
 * With a record store, the executable identity is proven from metadata and a
 * probe answer recorded for that identity is reused by a later process (#1723);
 * a recorded answer must still name an executable this runtime is.
 *
 * @param runtime The interpreter to probe.
 * @param env Caller environment merged over this process's.
 * @param cwd Working directory of the probe.
 * @param identities Optional record store of the caller's plugin cache.
 * @param onProof Receives whether the returned answer qualifies for reuse by
 *   the surrounding runtime resolution.
 * @param additionalProjectRoots Consumer roots excluded from probe scratch.
 * @evidence contracts/common.md#principled-implementation A child reports its own feature availability and executable; byte-aware before/after identity and same-executable proof authorize reuse only for a stable absolute runtime with empty NODE_OPTIONS or trusted `--require` preloads keyed by their observed module-graph digests, in process or through an answer recorded under that identity.
 * @evidence contracts/common.md#clear-and-simple-design One probe owner coordinates identity, spawning and parsing; the shared fingerprint helper owns file-content proof and the low-descriptor helper owns the POSIX launch distinction.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Feature availability comes from the actual interpreter rather than its name; descriptor fallback handles a supported kernel constraint and failures produce unsupported capabilities, not fabricated success.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain measured capabilities, reuse restrictions and freshness, with comments separating platform launch and cache permission from tags.
 * @evidence contracts/portability.md#os-neutral-implementation Shared environment merge and lookup apply native name identity to caller precedence and NODE_OPTIONS preload authority, including Windows aliases; Node spawn receives an executable and argv without shell syntax, and only POSIX descriptor exhaustion uses the isolated broker.
 * @evidence contracts/performance.md#efficient-algorithms Environment merge/name handling first decides cache eligibility. Eligible hits prove the executable from a record (three stats and one small read) or read B executable bytes; eligible misses acquire before/after identities around the actual probe. Ineligible calls retain the fresh child without reading executable bytes solely for the forbidden cache. Probe spawning/parsing, a possible descriptor-exhaustion retry and capture-file reads add text/environment/native lookup costs and transient output storage; this adapter sets no explicit byte quota.
 * @evidence contracts/performance.md#reuse-equivalent-work Stable absolute candidates that report their own executable share measured capability results, including false feature flags, within the process and across processes through the record store keyed by the full identity; changed executable bytes, link/target identity, preload options or wrapper identity require another probe, while failed probes without executable identity are not reused.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The synchronous probe owns child completion and fallback captures; finally attempts capture close/removal, whose helper suppresses cleanup failures, so native/file release is unconfirmed on failure. Capability entries retain absolute spellings and path/identity text with no eviction quota; failed identity validation can remove an entry. Returned capability copies transfer to callers.
 */
function javascriptRuntimeCapabilities(runtime, env, cwd, identities, onProof, additionalProjectRoots) {
    if (node_path_1.default.isAbsolute(runtime) && sameRuntimeExecutable(runtime, process.execPath)) {
        return {
            bun: typeof globalThis.Bun === "object",
            executable: process.execPath,
            registerHooks: typeof require("node:module").registerHooks === "function",
        };
    }
    // Inside a ttsx run this is the user's NODE_OPTIONS, not ttsx's preloads,
    // which would refuse the cache and run in the probe (#1740).
    const effectiveEnv = TtsxNodeOptions_1.TtsxNodeOptions.forHelpers(SidecarEnvironment_1.SidecarEnvironment.merge(process.env, env));
    const cacheKey = runtimeCapabilityCacheKey(runtime, effectiveEnv, cwd, identities);
    const beforeIdentity = cacheKey === undefined
        ? undefined
        : (0, runtimeExecutableIdentity_1.runtimeExecutableIdentity)(runtime, identities);
    if (cacheKey !== undefined && beforeIdentity !== undefined) {
        const cached = runtimeCapabilityCache.get(cacheKey);
        if (cached?.identity === beforeIdentity) {
            onProof?.(true);
            return { ...cached.capabilities };
        }
        runtimeCapabilityCache.delete(cacheKey);
        // WARNING (#1723): a launch is a new process, so the memo above is empty
        // on every CLI run. The same proven executable answers the same probe; the
        // record store carries that answer across processes.
        const recorded = recordedCapabilities(PluginLoadAnswers_1.PluginLoadAnswers.read(identities, RUNTIME_CAPABILITIES, [
            cacheKey,
            beforeIdentity,
        ]), runtime);
        if (recorded !== undefined) {
            runtimeCapabilityCache.set(cacheKey, {
                capabilities: { ...recorded },
                identity: beforeIdentity,
            });
            onProof?.(true);
            return recorded;
        }
    }
    const observePreloads = cacheKey?.includes("\0") === true;
    const preloadProbe = observePreloads
        ? `try {
        const fs = require("node:fs");
        answer.preloadGraph = [...new Set(Object.keys(require.cache).map(file => fs.realpathSync.native(file)))].sort();
      } catch {}`
        : "";
    const args = [
        "-e",
        `const Module = require("node:module"); const answer = { bun: typeof globalThis.Bun === "object", executable: process.execPath, registerHooks: typeof Module.registerHooks === "function" }; ${preloadProbe} process.stdout.write(JSON.stringify(answer));`,
    ];
    const options = {
        cwd,
        encoding: "utf8",
        env: effectiveEnv,
        timeout: 30_000,
        windowsHide: true,
    };
    let result = E2ETrace_1.E2ETrace.synchronous(runtime, args, options, "runtime-capability-probe", () => HeldTerminationSignals_1.HeldTerminationSignals.whileChildRuns(() => OwnedSynchronousProcess_1.OwnedSynchronousProcess.launch(runtime, args, {
        ...options,
        additionalProjectRoots,
    }) ?? node_child_process_1.default.spawnSync(runtime, args, options)));
    if (process.platform !== "win32" && (0, isSpawnSyncFdExhaustion_1.isSpawnSyncFdExhaustion)(result.error)) {
        const capture = (0, captureProcessOutput_1.captureProcessOutput)(process.env, undefined, cwd, additionalProjectRoots);
        try {
            const retried = (0, spawnSyncWithLowDescriptors_1.spawnSyncWithLowDescriptors)(runtime, args, { ...options, additionalProjectRoots }, { stderr: capture.stderrPath, stdout: capture.stdoutPath });
            const stdout = capture.read("stdout", "utf8");
            const stderr = capture.read("stderr", "utf8");
            result = {
                ...retried,
                output: [null, stdout, stderr],
                stderr,
                stdout,
            };
        }
        finally {
            capture.dispose();
        }
    }
    let capabilities = {
        bun: false,
        registerHooks: false,
    };
    let observedPreloadGraph;
    if (result.status === 0) {
        try {
            const parsed = JSON.parse(result.stdout);
            if (Array.isArray(parsed.preloadGraph))
                observedPreloadGraph = parsed.preloadGraph;
            capabilities = {
                bun: parsed.bun === true,
                ...(typeof parsed.executable === "string" &&
                    node_path_1.default.isAbsolute(parsed.executable)
                    ? { executable: node_path_1.default.resolve(parsed.executable) }
                    : {}),
                registerHooks: parsed.registerHooks === true,
            };
        }
        catch {
            // An incompatible executable is not a Node runtime candidate.
        }
    }
    // Cache successful absolute candidates only when the child reports that same
    // executable and both its lexical link and physical target retain the same
    // filesystem and actual content identity. Relative/bare commands and wrappers can resolve
    // differently by cwd/PATH/environment, failed probes without an executable
    // identity can become valid later, and NODE_OPTIONS can load mutable user
    // code, so none of those states are memoized. A successful probe can report
    // false for either feature and still be reused under the executable proof.
    // This removes a process spawn from the common path without
    // authorizing a replaced or redirected runtime in a long-lived host.
    const afterCacheKey = cacheKey === undefined ||
        (observePreloads && observedPreloadGraph === undefined)
        ? undefined
        : runtimeCapabilityCacheKey(runtime, effectiveEnv, cwd, identities, observedPreloadGraph);
    const afterIdentity = cacheKey === undefined
        ? undefined
        : (0, runtimeExecutableIdentity_1.runtimeExecutableIdentity)(runtime, identities);
    const proved = cacheKey !== undefined &&
        afterCacheKey === cacheKey &&
        capabilities.executable !== undefined &&
        beforeIdentity !== undefined &&
        beforeIdentity === afterIdentity &&
        sameRuntimeExecutable(runtime, capabilities.executable);
    if (proved) {
        runtimeCapabilityCache.set(cacheKey, {
            capabilities: { ...capabilities },
            identity: afterIdentity,
        });
        PluginLoadAnswers_1.PluginLoadAnswers.write(identities, RUNTIME_CAPABILITIES, [cacheKey, afterIdentity], capabilities);
    }
    onProof?.(proved);
    return capabilities;
}
/** Answer family of measured runtime capabilities (`PluginLoadAnswers`). */
const RUNTIME_CAPABILITIES = "javascript-runtime-capabilities";
/**
 * A recorded probe answer in the shape the probe produces, still naming an
 * executable this runtime is, or `undefined`.
 */
function recordedCapabilities(value, runtime) {
    if (typeof value !== "object" || value === null)
        return undefined;
    const recorded = value;
    if (typeof recorded.bun !== "boolean" ||
        typeof recorded.registerHooks !== "boolean" ||
        typeof recorded.executable !== "string" ||
        !node_path_1.default.isAbsolute(recorded.executable) ||
        !sameRuntimeExecutable(runtime, recorded.executable))
        return undefined;
    return {
        bun: recorded.bun,
        executable: recorded.executable,
        registerHooks: recorded.registerHooks,
    };
}
const runtimeCapabilityCache = new Map();
/** True when a probe ran the candidate itself rather than a mutable wrapper. */
function sameRuntimeExecutable(candidate, executable) {
    try {
        const candidateStats = node_fs_1.default.statSync(candidate, { bigint: true });
        const executableStats = node_fs_1.default.statSync(executable, { bigint: true });
        return ((candidateStats.ino !== 0n &&
            candidateStats.dev === executableStats.dev &&
            candidateStats.ino === executableStats.ino) ||
            node_fs_1.default.realpathSync.native(candidate) === node_fs_1.default.realpathSync.native(executable));
    }
    catch {
        return false;
    }
}
/**
 * Stable cache key for an absolute runtime with empty `NODE_OPTIONS` or only
 * trusted `--require`/`-r` preloads (`TrustedNodeOptions`).
 */
function runtimeCapabilityCacheKey(runtime, env, cwd, identities, expectedPreloadGraph) {
    if (!node_path_1.default.isAbsolute(runtime))
        return undefined;
    const preloadKey = TrustedNodeOptions_1.TrustedNodeOptions.key({
        cwd,
        env,
        runtime,
        identities,
        expectedPreloadGraph,
    });
    if (preloadKey === null)
        return undefined;
    const resolved = node_path_1.default.resolve(runtime);
    return preloadKey === "" ? resolved : `${resolved}\0${preloadKey}`;
}
//# sourceMappingURL=javascriptRuntimeCapabilities.js.map