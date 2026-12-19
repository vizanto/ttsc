"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.inspectPluginBuildLock = inspectPluginBuildLock;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const SourceNativeRetirement_1 = require("../../../internal/SourceNativeRetirement");
const isContendedCandidateRename_1 = require("../../../internal/isContendedCandidateRename");
const PluginBuildLockOwner_1 = require("./PluginBuildLockOwner");
const PluginBuildLockProtocol_1 = require("./PluginBuildLockProtocol");
/**
 * Classify the current state of a plugin build lock directory.
 *
 * Occupied v3 observations register this process as a fence holder and confirm
 * the generation before returning. These records move into its tombstone and
 * remain until the observer is provably gone. No heartbeat or timeout
 * establishes that a live observer cannot act.
 *
 * An owner record whose generation is missing or mismatched remains active and
 * inconclusive: another generation's absent PID cannot authorize this one.
 * Unusable owner metadata also remains inconclusive regardless of age. Ordinary
 * v3 publication includes the complete owner record; old legacy builders could
 * continue after best-effort owner publication failed.
 *
 * Unknown or malformed native guards refuse same-key observations. Pending
 * guards preserve active ownership even when the Node holder is absent, so
 * bounded wait cannot turn PID or age into native reclamation authority.
 *
 * @evidence contracts/common.md#principled-implementation An observer is registered under a captured generation before owner classification; generation rechecks prevent a replacement from inheriting the captured fence, whose reserved retirement destination survives the builder's death.
 * @evidence contracts/common.md#clear-and-simple-design Protocol selection, generation observation and legacy fence capture have separate helpers; the public result distinguishes absence from active and abandoned ownership.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A replaced generation causes re-observation or a released handoff; ambiguous process errors are not interpreted as death, and observer age cannot replace liveness proof.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe observer registration, token retention and inconclusive owner metadata before the tags; private comments explain generation races and legacy record compatibility.
 * @evidence contracts/portability.md#os-neutral-implementation Node filesystem and path APIs carry native access, while ESRCH-only local probing distinguishes absent processes from permission failure or remote identity.
 * @evidence contracts/performance.md#efficient-algorithms Each observation scans native guards before direct generation paths; it does not scan generation directories; costs include native path resolution and protocol/generation/owner/fence JSON bytes, hostname checks and optional liveness probes. Publication adds candidate writes/rename/recursive cleanup. Failed v3 registration or changing legacy capture can re-enter the synchronous loop, which has no attempt or elapsed-time bound here.
 * @evidence contracts/performance.md#reuse-equivalent-work A module's nonce shares one observer registration across polls of the same generation; liveness and current identity remain freshly observed because they can change between requests.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Candidate records have finally cleanup that can fail, including after publication. Published records remain under the cooperating collector policy until observer absence is proven; distinct generations observed by live/unknown processes have no count or age bound here. Continued pathname churn may retain this synchronous observation without a deadline; it starts no asynchronous task.
 */
function inspectPluginBuildLock(lockDir, observeOutput = false) {
    const protocolDir = PluginBuildLockProtocol_1.PluginBuildLockProtocol.pluginBuildLockProtocolDir(lockDir);
    SourceNativeRetirement_1.SourceNativeRetirement.assertAvailable(protocolDir);
    for (;;) {
        if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isPluginBuildLockProtocolV3(protocolDir)) {
            const current = inspectV3PluginBuildLock(protocolDir, observeOutput);
            if (current.state !== "released") {
                return current;
            }
        }
        const legacy = captureLegacyPluginBuildLockFence(lockDir);
        if (legacy !== null) {
            return inspectLegacyPluginBuildLock(lockDir, legacy);
        }
        if (pluginBuildLockPathMissing(lockDir)) {
            return { state: "released" };
        }
        // The path changed while its legacy fence was being captured. Re-observe
        // the replacement rather than attaching the old state to a new owner.
    }
}
// Each loaded module records one observer per generation. A random process
// incarnation token keeps a reused PID or another worker's module separate.
const PLUGIN_BUILD_LOCK_OBSERVER = node_crypto_1.default.randomBytes(16).toString("hex");
function inspectV3PluginBuildLock(lockDir, observeOutput) {
    const generationDir = node_path_1.default.join(lockDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_CURRENT_DIR);
    const observed = pluginBuildLockDirectoryIdentity(generationDir);
    const generation = readPluginBuildLockGeneration(generationDir);
    if (generation === null) {
        if (observed === null ||
            observed !== pluginBuildLockDirectoryIdentity(generationDir)) {
            return { state: "released" };
        }
        throw new Error(`ttsc plugin build lock has no valid ${PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_GENERATION_FILE}: ${generationDir}`);
    }
    if (!registerPluginBuildLockObserver(lockDir, generationDir, generation)) {
        return { state: "released" };
    }
    const fence = { protocol: "v3", generation };
    const owner = PluginBuildLockOwner_1.PluginBuildLockOwner.read(generationDir);
    const outputBytes = observeOutput && owner?.generation === generation
        ? observeBuildOutput(generationDir)
        : undefined;
    // Owner and generation are read through a mutable current pathname. A
    // replacement must not inherit an earlier generation's liveness decision.
    if (readPluginBuildLockGeneration(generationDir) !== generation) {
        return { state: "released" };
    }
    if (owner !== null) {
        const label = PluginBuildLockOwner_1.PluginBuildLockOwner.describe(owner);
        if (owner.generation !== generation) {
            return {
                state: "active",
                owner: `${label} with unconfirmed generation metadata`,
                fence,
            };
        }
        if (PluginBuildLockOwner_1.PluginBuildLockOwner.gone(owner)) {
            if (SourceNativeRetirement_1.SourceNativeRetirement.isProtected(lockDir))
                return {
                    state: "active",
                    owner: `${label} with native retirement pending`,
                    fence,
                };
            return {
                state: "abandoned",
                reason: `${label} is no longer running`,
                fence,
            };
        }
        return {
            state: "active",
            owner: label,
            fence,
            ...(outputBytes === undefined ? {} : { outputBytes }),
        };
    }
    // Normal v3 publication includes a complete owner record. Its absence or
    // unreadability is inconclusive, not a creator window that age can expire.
    return {
        state: "active",
        owner: `lock generation with unconfirmed ${PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_OWNER_FILE}`,
        fence,
    };
}
/** Observe only the size of the running build's ordinary diagnostics file. */
function observeBuildOutput(generationDir) {
    try {
        const directory = node_path_1.default.join(generationDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_CAPTURE_DIR);
        if (!node_fs_1.default.lstatSync(directory).isDirectory())
            return undefined;
        const output = node_fs_1.default.lstatSync(node_path_1.default.join(directory, "stderr"));
        return output.isFile() ? output.size : undefined;
    }
    catch {
        return undefined;
    }
}
/**
 * Publish this process's fence ownership before returning an observation. A
 * claim moves with current into its tombstone. Retirement prevents further
 * claims from entering that old generation, so collection sees a closed set.
 */
function registerPluginBuildLockObserver(protocolDir, generationDir, generation) {
    const observers = node_path_1.default.join(generationDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_OBSERVERS_DIR);
    const observer = node_path_1.default.join(observers, PLUGIN_BUILD_LOCK_OBSERVER);
    try {
        node_fs_1.default.mkdirSync(observers);
    }
    catch (error) {
        if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error))
            return false;
        if (error.code !== "EEXIST")
            throw error;
    }
    if (!node_fs_1.default.existsSync(observer)) {
        const candidate = node_path_1.default.join(protocolDir, `observer-candidate-${PLUGIN_BUILD_LOCK_OBSERVER}-${generation}`);
        node_fs_1.default.mkdirSync(candidate);
        try {
            node_fs_1.default.writeFileSync(node_path_1.default.join(candidate, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_OWNER_FILE), `${JSON.stringify({ hostname: node_os_1.default.hostname(), pid: process.pid })}\n`, { encoding: "utf8", flag: "wx" });
            try {
                node_fs_1.default.renameSync(candidate, observer);
            }
            catch (error) {
                if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error))
                    return false;
                if (!PluginBuildLockProtocol_1.PluginBuildLockProtocol.isRenameDestinationOccupied(error, observer))
                    throw error;
            }
        }
        finally {
            node_fs_1.default.rmSync(candidate, { force: true, recursive: true });
        }
    }
    // A claim accidentally published into a successor cannot authorize the old
    // fence. Its harmless extra record is collected when this process exits.
    return readPluginBuildLockGeneration(generationDir) === generation;
}
function inspectLegacyPluginBuildLock(lockDir, legacy) {
    const owner = PluginBuildLockOwner_1.PluginBuildLockOwner.read(lockDir);
    if (owner !== null) {
        const label = PluginBuildLockOwner_1.PluginBuildLockOwner.describe(owner);
        if (PluginBuildLockOwner_1.PluginBuildLockOwner.gone(owner)) {
            return {
                state: "abandoned",
                reason: `${label} is no longer running`,
                fence: legacy.fence,
            };
        }
        return {
            state: "active",
            owner: label,
            fence: legacy.fence,
        };
    }
    // Old builders treated owner publication as best effort and could continue
    // working without that file. Directory age cannot prove their task ended.
    return {
        state: "active",
        owner: `legacy lock with unconfirmed ${PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_OWNER_FILE}`,
        fence: legacy.fence,
    };
}
function captureLegacyPluginBuildLockFence(lockDir) {
    if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isPluginBuildLockProtocolV3(lockDir)) {
        return null;
    }
    let legacyMtimeMs;
    try {
        legacyMtimeMs = node_fs_1.default.statSync(lockDir).mtimeMs;
    }
    catch (error) {
        if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error))
            return null;
        throw error;
    }
    const fenceDir = node_path_1.default.join(lockDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_LEGACY_FENCE_DIR);
    let captured = PluginBuildLockProtocol_1.PluginBuildLockProtocol.readLegacyPluginBuildLockFence(fenceDir);
    if (captured === null) {
        const generation = node_crypto_1.default.randomBytes(16).toString("hex");
        // Keep candidates beside the legacy lock. Creating one inside `lockDir`
        // would advance its mtime before a contender publishes the shared fence;
        // a concurrent contender could then record an old lock as freshly created.
        const candidateDir = `${lockDir}.legacy-candidate-${generation}`;
        try {
            node_fs_1.default.mkdirSync(candidateDir);
            node_fs_1.default.writeFileSync(node_path_1.default.join(candidateDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_LEGACY_FENCE_RECORD), `${JSON.stringify({ generation, legacyMtimeMs })}\n`, "utf8");
            try {
                node_fs_1.default.renameSync(candidateDir, fenceDir);
                captured = {
                    fence: { protocol: "legacy", generation },
                    legacyMtimeMs,
                };
            }
            catch (error) {
                if ((0, isContendedCandidateRename_1.isContendedCandidateRename)(error)) {
                    captured =
                        PluginBuildLockProtocol_1.PluginBuildLockProtocol.readLegacyPluginBuildLockFence(fenceDir);
                    // The fence lives inside the legacy lock, so a fence another
                    // process recorded and that is gone by now went with a lock that
                    // was released or retired meanwhile.
                    if (captured === null && !node_fs_1.default.existsSync(fenceDir))
                        return null;
                }
                else if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error)) {
                    return null;
                }
                else {
                    throw error;
                }
            }
        }
        catch (error) {
            if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error)) {
                return null;
            }
            throw error;
        }
        finally {
            node_fs_1.default.rmSync(candidateDir, { force: true, recursive: true });
        }
    }
    if (captured === null) {
        throw new Error(`invalid legacy plugin build lock fence: ${fenceDir}`);
    }
    // A stale observer can resume after the legacy holder released or another
    // process retired the path. Confirm both the legacy layout and token after
    // publication; v3 ownership is kept in the orthogonal sibling directory.
    const confirmed = PluginBuildLockProtocol_1.PluginBuildLockProtocol.readLegacyPluginBuildLockFence(fenceDir);
    if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isPluginBuildLockProtocolV3(lockDir) ||
        confirmed === null ||
        confirmed.fence.generation !== captured.fence.generation) {
        return null;
    }
    return captured;
}
function readPluginBuildLockGeneration(generationDir) {
    try {
        const generation = node_fs_1.default
            .readFileSync(node_path_1.default.join(generationDir, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_GENERATION_FILE), "utf8")
            .trim();
        return PluginBuildLockProtocol_1.PluginBuildLockProtocol.isPluginBuildLockGeneration(generation)
            ? generation
            : null;
    }
    catch {
        return null;
    }
}
/**
 * Whether a path lookup proves absence. Permission and sharing failures are
 * inconclusive, never evidence of a released or old abandoned generation.
 */
function pluginBuildLockPathMissing(lockDir) {
    try {
        node_fs_1.default.statSync(lockDir);
        return false;
    }
    catch (error) {
        return PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error);
    }
}
function pluginBuildLockDirectoryIdentity(directory) {
    try {
        const stat = node_fs_1.default.statSync(directory, { bigint: true });
        return `${stat.dev}:${stat.ino}`;
    }
    catch (error) {
        if (PluginBuildLockProtocol_1.PluginBuildLockProtocol.isMissingPathError(error)) {
            return null;
        }
        throw error;
    }
}
//# sourceMappingURL=inspectPluginBuildLock.js.map