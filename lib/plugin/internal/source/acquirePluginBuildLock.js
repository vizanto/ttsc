"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.acquirePluginBuildLock = acquirePluginBuildLock;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const E2ETrace_1 = require("../../../internal/E2ETrace");
const SourceNativeRetirement_1 = require("../../../internal/SourceNativeRetirement");
const isContendedCandidateRename_1 = require("../../../internal/isContendedCandidateRename");
const PluginBuildLockProtocol_1 = require("./PluginBuildLockProtocol");
/**
 * Atomically acquire the current generation in a v3 coordination directory.
 *
 * A non-empty candidate is renamed to `current`. Directory rename cannot
 * replace a non-empty `current`, so exactly one contender wins without an
 * empty-owner publication window. `null` means admission was unavailable: a
 * legacy path, contention or a missing rename pathname can produce it. It does
 * not identify which peer won or prove another producer completed.
 *
 * The caller releases the returned lease in finally after its actual payload
 * callback ends. Its independent completion nonce qualifies that task's marker.
 * The persistent protocol root and retired identities outlive the binary cache
 * entry. Old v2 clients use another namespace and do not share this version's
 * build serialization. Legacy clients also cannot provide a cross-path
 * compare-and-swap.
 *
 * Pending native guards return null so existing same-key bounded waiters
 * continue without acquiring or stealing. Unknown or malformed guards refuse
 * admission explicitly. Independent keys and shared Go caches stay concurrent.
 *
 * Opt-in diagnostics retain the already-observed destination and v3-layout
 * decisions when initialization rename fails. They perform no extra filesystem
 * query and do not classify an unknown layout as a successful peer.
 *
 * @evidence contracts/common.md#principled-implementation Publishing a complete nonempty candidate by directory rename gives one v3 contender ownership; another nonempty current cannot be replaced by that rename.
 * @evidence contracts/common.md#clear-and-simple-design Acquisition owns complete metadata publication and candidate cleanup; the caller owns building and finally release through the returned lease.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A lost publication race returns null; it never force-removes a holder or substitutes uncoordinated success for failed acquisition.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain atomic publication, null, lease cleanup and the actual older-version serialization limits before the tags.
 * @evidence contracts/portability.md#os-neutral-implementation Node paths and directory operations preserve native naming, reject symlink legacy lock paths and distinguish rename contention through the platform error adapter.
 * @evidence contracts/performance.md#efficient-algorithms Acquisition scans native guard metadata before a fixed set of lock operations; it neither scans sibling generations nor enumerates processes. Work includes native path construction/resolution, protocol marker bytes and host/PID/generation JSON construction and writes; initialization and attempt cleanup recursively remove their candidate contents.
 * @evidence contracts/performance.md#reuse-equivalent-work A cache-key lock selects one producer among v3 consumers; binary identity and under-lock publication rechecking remain the build caller's responsibility, not assumptions made by a matching lock path.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Candidates have finally-based removal, which can fail or override the result. Successful return transfers a winning generation to the caller; cleanup failure after publication can leave ownership without a returned lease. Persistent roots remain per historical key for fencing, with no constant historical-key bound here.
 */
function acquirePluginBuildLock(lockDir) {
    // A legacy holder owns the old path. Never publish v3 ownership into that
    // deletable namespace; wait until the legacy generation is released or
    // reclaimed, then use the orthogonal persistent v3 directory.
    if (pluginBuildLockPathExists(lockDir)) {
        return null;
    }
    const protocolDir = PluginBuildLockProtocol_1.PluginBuildLockProtocol.pluginBuildLockProtocolDir(lockDir);
    SourceNativeRetirement_1.SourceNativeRetirement.assertAvailable(protocolDir);
    if (SourceNativeRetirement_1.SourceNativeRetirement.isProtected(protocolDir))
        return null;
    ensurePluginBuildLockProtocol(protocolDir);
    // Close the initialization window as far as the legacy protocol permits. A
    // legacy holder that appeared while v3 was initialized still blocks this
    // acquisition. (A legacy executable cannot provide a true cross-path CAS.)
    if (pluginBuildLockPathExists(lockDir)) {
        return null;
    }
    const generation = node_crypto_1.default.randomBytes(16).toString("hex");
    const completionNonce = node_crypto_1.default.randomBytes(16).toString("hex");
    const candidateDir = node_path_1.default.join(protocolDir, `candidate-${generation}`);
    node_fs_1.default.mkdirSync(candidateDir);
    try {
        node_fs_1.default.writeFileSync(node_path_1.default.join(candidateDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_GENERATION_FILE), `${generation}\n`, { encoding: "utf8", flag: "wx" });
        writePluginBuildLockOwner(candidateDir, generation, completionNonce);
        try {
            node_fs_1.default.renameSync(candidateDir, node_path_1.default.join(protocolDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_CURRENT_DIR));
        }
        catch (error) {
            if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error) ||
                (0, isContendedCandidateRename_1.isContendedCandidateRename)(error)) {
                return null;
            }
            throw error;
        }
        SourceNativeRetirement_1.SourceNativeRetirement.register({
            fenceRoot: protocolDir,
            retainedPaths: [lockDir, lockDir.slice(0, -".lock".length)],
            generation,
            completionNonce,
        });
        return { protocol: "v3", generation, completionNonce };
    }
    finally {
        // The candidate name contains this process's random generation and can
        // never alias `current` or another contender's candidate.
        node_fs_1.default.rmSync(candidateDir, { force: true, recursive: true });
    }
}
function ensurePluginBuildLockProtocol(protocolDir) {
    if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isPluginBuildLockProtocolV3(protocolDir)) {
        return;
    }
    const generation = node_crypto_1.default.randomBytes(16).toString("hex");
    const candidateDir = `${protocolDir}.candidate-${generation}`;
    node_fs_1.default.mkdirSync(candidateDir);
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.join(candidateDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_RETIRED_DIR));
        node_fs_1.default.writeFileSync(node_path_1.default.join(candidateDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_PROTOCOL_FILE), PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_PROTOCOL, { encoding: "utf8", flag: "wx" });
        try {
            node_fs_1.default.renameSync(candidateDir, protocolDir);
        }
        catch (error) {
            const occupied = PluginBuildLockProtocol_1.PluginBuildLockProtocol.isRenameDestinationOccupied(error, protocolDir);
            // Preserve the original short-circuit: a missing destination does not
            // acquire a new layout observation just for diagnostics.
            const recognized = occupied &&
                PluginBuildLockProtocol_1.PluginBuildLockProtocol.isPluginBuildLockProtocolV3(protocolDir);
            if (process.env.TTSC_E2E_TRACE) {
                try {
                    E2ETrace_1.E2ETrace.capabilityResolution("plugin-build-lock-protocol-rename-refused", {
                        protocolDir,
                        candidateDir,
                        destinationOccupied: occupied,
                        protocolV3: occupied ? recognized : null,
                        outcome: recognized ? "peer-initialized" : "rethrow",
                        errorName: error instanceof Error ? error.name : null,
                        errorMessage: error instanceof Error ? error.message : null,
                        errorCode: typeof error === "object" &&
                            error !== null &&
                            "code" in error &&
                            typeof error.code === "string"
                            ? error.code
                            : null,
                        errorErrno: typeof error === "object" &&
                            error !== null &&
                            "errno" in error &&
                            typeof error.errno === "number"
                            ? error.errno
                            : null,
                    });
                }
                catch {
                    // Diagnostics cannot replace either peer acceptance or this error.
                }
            }
            if (recognized)
                return;
            throw error;
        }
    }
    finally {
        node_fs_1.default.rmSync(candidateDir, { force: true, recursive: true });
    }
}
function writePluginBuildLockOwner(generationDir, generation, completionNonce) {
    node_fs_1.default.writeFileSync(node_path_1.default.join(generationDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_OWNER_FILE), `${JSON.stringify({
        generation,
        completionNonce,
        hostname: node_os_1.default.hostname(),
        pid: process.pid,
        startedAt: new Date().toISOString(),
    }, null, 2)}\n`, "utf8");
}
function pluginBuildLockPathExists(lockDir) {
    try {
        const stats = node_fs_1.default.lstatSync(lockDir);
        if (!stats.isDirectory() || stats.isSymbolicLink()) {
            throw new Error(`ttsc: unsafe plugin build lock path: ${lockDir}`);
        }
        return true;
    }
    catch (error) {
        if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error))
            return false;
        throw error;
    }
}
//# sourceMappingURL=acquirePluginBuildLock.js.map