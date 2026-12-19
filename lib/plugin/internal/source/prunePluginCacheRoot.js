"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.prunePluginCacheRoot = prunePluginCacheRoot;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const SourceNativeRetirement_1 = require("../../../internal/SourceNativeRetirement");
const CachePrunePolicy_1 = require("./CachePrunePolicy");
const PluginBinaryUse_1 = require("./PluginBinaryUse");
const PluginBuildLockOwner_1 = require("./PluginBuildLockOwner");
const PluginBuildLockProtocol_1 = require("./PluginBuildLockProtocol");
const SourceBuildCacheLayout_1 = require("./SourceBuildCacheLayout");
const acquirePluginBuildLock_1 = require("./acquirePluginBuildLock");
const inspectPluginBuildLock_1 = require("./inspectPluginBuildLock");
const reclaimPluginBuildLock_1 = require("./reclaimPluginBuildLock");
const releasePluginBuildLock_1 = require("./releasePluginBuildLock");
/**
 * Attempt age/size-based eviction in the plugin binary cache.
 *
 * Normally once a day (unless `force`), entries unused for 30 days are eligible
 * for removal and, past a 2 GiB threshold, oldest eligible entries are removed
 * toward 80% of it (`CachePrunePolicy`). A target-sized cohort of recently used
 * entries, active builds and entries named in `protectedEntries` survive. When
 * the protected set alone keeps the root over the ceiling, the daily marker is
 * backdated so a later invocation becomes eligible after the protection window
 * instead of a day later. Failed removals, protected/live/unknown owners and
 * incomplete accounting can leave the cache above its thresholds indefinitely.
 * Exceptions are swallowed; native calls and delegated retries can still block
 * a build.
 *
 * Payload deletion acquires the same v3 per-key lease as a builder. A task
 * retired while it was still running remains protected until its exact
 * release-owned completion or proven process absence. Old v2 clients use an
 * independent namespace, so their liveness check is conservative observation
 * rather than atomic cross-version serialization. Returned binaries have
 * independent process-reader reservations. Deletion inspects them under its key
 * lease and preserves live or unknown consumers, including after a producer has
 * completed and released its build lease.
 *
 * Pending, unknown or malformed native guards protect both payload and lock
 * history independently of owner PID or age. Older compiler versions do not
 * implement this protection and cannot safely share quarantined roots.
 *
 * Binary eviction preserves coordination roots. A v3 retired generation is
 * reclaimed only after its holder and every registered observer are provably
 * gone; their tokens may otherwise still act on that generation. Older v2
 * generations have no observer registry and remain untouched. Persistent roots
 * therefore still grow with historical keys even after binaries are evicted.
 *
 * @evidence contracts/common.md#principled-implementation Binary deletion acquires a v3 per-key lease and rechecks old v2 plus unfinished retired-task ownership; completed payload work and reusable fence history have distinct proofs, under the cooperating protocol's lifetime premises.
 * @evidence contracts/common.md#clear-and-simple-design Binary accounting and generation-history reclamation remain separate phases because their ownership lifetimes differ.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Old v2 capabilities are not assumed expired; unknown ownership defers reclamation instead of hiding protocol uncertainty under a timeout.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs distinguish target-sized recent protection, retry behavior and persistent coordination-root growth.
 * @evidence contracts/portability.md#os-neutral-implementation Root and history-child lstat/realpath checks and payload Dirent selection use observed native kinds and spelling; these sequential observations do not pin pathnames against replacement. Native deletion failures defer eviction without assuming volume case policy.
 * @evidence contracts/performance.md#efficient-algorithms Age and size phases take two recursive payload metadata snapshots; two entry sorts add O(E log E) comparisons. Work includes entry/path text, native size/timestamp observations, explicit exclusions and repeated per-key owner/generation/observer/reader JSON and liveness scans, plus recursive deletion contents. Binary bytes are not read, but inaccessible size observations can undercount. Delegated lock inspection/retirement can retry without a deadline.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Producers and build locks establish valid binary reuse; this operation selects reclamation candidates.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources Each deletion attempt owns one v3 lease with finally release/reporting; cleanup failure may retain ownership, and eligible native retries can block indefinitely. Inspection can publish process-lifetime observer records. Removal of payload/history is attempted, not guaranteed: live/unknown readers, protected entries, failures, old v2 history and persistent roots can retain bytes or historical keys without a finite bound. Backdated markers only enable a later invocation.
 */
function prunePluginCacheRoot(root, options = {}) {
    try {
        const cacheRoot = SourceBuildCacheLayout_1.SourceBuildCacheLayout.canonicalPluginCacheRoot(root);
        const marker = node_path_1.default.join(cacheRoot, CachePrunePolicy_1.CachePrunePolicy.GC_MARKER_FILE);
        const now = options.now ?? Date.now();
        const lastRun = SourceBuildCacheLayout_1.SourceBuildCacheLayout.readTimestamp(marker);
        if (options.force !== true &&
            lastRun !== null &&
            lastRun <= now &&
            now - lastRun < CachePrunePolicy_1.CachePrunePolicy.GC_INTERVAL_MS) {
            return;
        }
        const remainingBytes = prunePluginCacheEntries(cacheRoot, {
            maxBytes: options.maxBytes ?? CachePrunePolicy_1.CachePrunePolicy.MAX_BYTES,
            now,
            protectedEntries: canonicalPluginCacheProtectedEntries(cacheRoot, options.protectedEntries ?? []),
            protectedAgeMs: options.protectedAgeMs ?? CachePrunePolicy_1.CachePrunePolicy.PROTECTED_AGE_MS,
            targetBytes: options.targetBytes ?? CachePrunePolicy_1.CachePrunePolicy.TARGET_BYTES,
        });
        pruneRetiredLockGenerations(cacheRoot);
        const maxBytes = options.maxBytes ?? CachePrunePolicy_1.CachePrunePolicy.MAX_BYTES;
        const protectedAgeMs = options.protectedAgeMs ?? CachePrunePolicy_1.CachePrunePolicy.PROTECTED_AGE_MS;
        const markerTimestamp = remainingBytes > maxBytes
            ? now - CachePrunePolicy_1.CachePrunePolicy.GC_INTERVAL_MS + protectedAgeMs
            : now;
        SourceBuildCacheLayout_1.SourceBuildCacheLayout.replaceCacheMetadataFile(marker, `${markerTimestamp}\n`);
    }
    catch {
        // Plugin-cache GC is opportunistic; builds still proceed when it fails.
    }
}
/** Resolve explicit GC exclusions without accepting aliases outside root. */
function canonicalPluginCacheProtectedEntries(root, entries) {
    const protectedEntries = new Set();
    for (const entry of entries) {
        const candidate = node_path_1.default.resolve(entry);
        const stats = node_fs_1.default.lstatSync(candidate);
        if (!stats.isDirectory() || stats.isSymbolicLink()) {
            throw new Error(`ttsc: unsafe protected plugin cache entry: ${entry}`);
        }
        const physical = node_fs_1.default.realpathSync.native(candidate);
        if (node_path_1.default.dirname(physical) !== root) {
            throw new Error(`ttsc: protected plugin cache entry escaped root: ${entry}`);
        }
        protectedEntries.add(physical);
    }
    return protectedEntries;
}
/** Evict unused binary entries and then oldest unprotected entries over budget. */
function prunePluginCacheEntries(root, options) {
    const entries = collectPluginCacheEntries(root, options.now);
    for (const entry of entries) {
        if (options.now - entry.lastUsedAt <= CachePrunePolicy_1.CachePrunePolicy.ENTRY_MAX_AGE_MS ||
            options.protectedEntries.has(entry.dir) ||
            pluginCacheEntryHasActiveBuild(entry)) {
            continue;
        }
        removeCacheEntry(entry);
    }
    const remaining = collectPluginCacheEntries(root, options.now);
    let total = remaining.reduce((sum, entry) => sum + entry.size, 0);
    if (total <= options.maxBytes) {
        return total;
    }
    const protectedEntries = new Set(options.protectedEntries);
    let protectedBytes = 0;
    for (const entry of [...remaining].sort((a, b) => b.lastUsedAt - a.lastUsedAt)) {
        if (pluginCacheEntryHasActiveBuild(entry)) {
            protectedEntries.add(entry.dir);
            continue;
        }
        if (options.now - entry.lastUsedAt > options.protectedAgeMs)
            continue;
        if (protectedBytes >= options.targetBytes)
            continue;
        if (protectedBytes + entry.size > options.targetBytes)
            continue;
        protectedEntries.add(entry.dir);
        protectedBytes += entry.size;
    }
    for (const entry of remaining.sort((a, b) => a.lastUsedAt - b.lastUsedAt)) {
        if (total <= options.targetBytes) {
            return total;
        }
        if (protectedEntries.has(entry.dir))
            continue;
        if (removeCacheEntry(entry))
            total -= entry.size;
    }
    return total;
}
/** Protect a binary while current or previous-protocol ownership may be live. */
function pluginCacheEntryHasActiveBuild(entry) {
    const lockDir = `${entry.dir}.lock`;
    try {
        if (pluginCacheEntryHasLiveV2Build(entry))
            return true;
        return (0, inspectPluginBuildLock_1.inspectPluginBuildLock)(lockDir).state === "active";
    }
    catch {
        // Malformed or unreadable coordination state cannot disprove ownership.
        return true;
    }
}
/**
 * Protect an old v2 current owner unless its absence is established. Old
 * clients do not share the v3 acquisition transaction, so this observation
 * cannot provide atomic exclusion against a later old-client acquisition.
 */
function pluginCacheEntryHasLiveV2Build(entry) {
    const current = node_path_1.default.join(`${entry.dir}.lock.v2`, "current");
    try {
        node_fs_1.default.lstatSync(current);
    }
    catch (error) {
        return error.code !== "ENOENT";
    }
    try {
        const generation = node_fs_1.default
            .readFileSync(node_path_1.default.join(current, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_GENERATION_FILE), "utf8")
            .trim();
        const owner = readQualifiedPluginCacheTaskOwner(current, generation);
        return owner === null || !PluginBuildLockOwner_1.PluginBuildLockOwner.gone(owner);
    }
    catch {
        return true;
    }
}
/**
 * Protect payloads of retired tasks that may still publish or delete.
 *
 * Exact release-owned completion ends payload activity without revoking the
 * independently retained fence. A live or uncertain holder without that witness
 * remains protected, even though current ownership has moved on.
 */
function pluginCacheEntryHasUnfinishedRetiredTask(lockDir) {
    const protocolRoot = PluginBuildLockProtocol_1.PluginBuildLockProtocol.pluginBuildLockProtocolDir(lockDir);
    const retired = node_path_1.default.join(protocolRoot, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_RETIRED_DIR);
    if (!isOrdinaryCacheChild(protocolRoot, retired))
        return true;
    try {
        for (const generation of node_fs_1.default.readdirSync(retired)) {
            const location = node_path_1.default.join(retired, generation);
            if (!isOrdinaryCacheChild(retired, location))
                return true;
            if (PluginBuildLockOwner_1.PluginBuildLockOwner.taskComplete(location, generation))
                continue;
            const owner = readQualifiedPluginCacheTaskOwner(location, generation);
            if (owner === null || !PluginBuildLockOwner_1.PluginBuildLockOwner.gone(owner))
                return true;
        }
        return false;
    }
    catch {
        return true;
    }
}
/**
 * Correlate a holder's absence proof with the generation being reclaimed. A
 * syntactically valid but unrelated owner record cannot authorize payload or
 * history deletion; its generation and the immutable generation file must
 * identify this same task.
 */
function readQualifiedPluginCacheTaskOwner(location, generation) {
    if (!PluginBuildLockProtocol_1.PluginBuildLockProtocol.isPluginBuildLockGeneration(generation)) {
        return null;
    }
    try {
        const recorded = node_fs_1.default
            .readFileSync(node_path_1.default.join(location, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_GENERATION_FILE), "utf8")
            .trim();
        if (recorded !== generation)
            return null;
        const owner = PluginBuildLockOwner_1.PluginBuildLockOwner.read(location);
        return owner?.generation === generation ? owner : null;
    }
    catch {
        return null;
    }
}
/** Snapshot ordinary binary directories separately from coordination roots. */
function collectPluginCacheEntries(root, now) {
    const entries = [];
    let dirents;
    try {
        dirents = node_fs_1.default.readdirSync(root, { withFileTypes: true });
    }
    catch {
        return entries;
    }
    for (const dirent of dirents) {
        if (!dirent.isDirectory() ||
            dirent.name.endsWith(".lock") ||
            dirent.name.includes(".lock.")) {
            continue;
        }
        const dir = node_path_1.default.join(root, dirent.name);
        const lastUsedAt = readCacheEntryLastUsedAt(dir, now);
        entries.push({
            dir,
            lastUsedAt,
            size: directorySize(dir),
        });
    }
    return entries;
}
/** Read usage metadata, falling back to binary or directory timestamps. */
function readCacheEntryLastUsedAt(dir, now) {
    const touched = SourceBuildCacheLayout_1.SourceBuildCacheLayout.readTimestamp(node_path_1.default.join(dir, SourceBuildCacheLayout_1.SourceBuildCacheLayout.CACHE_LAST_USED_FILE));
    if (touched !== null) {
        return touched;
    }
    for (const name of ["plugin", "plugin.exe"]) {
        try {
            return node_fs_1.default.statSync(node_path_1.default.join(dir, name)).mtimeMs;
        }
        catch { }
    }
    try {
        return node_fs_1.default.statSync(dir).mtimeMs;
    }
    catch {
        return now;
    }
}
/** Sum ordinary payload-file bytes without following listed symbolic entries. */
function directorySize(dir) {
    let total = 0;
    let entries;
    try {
        entries = node_fs_1.default.readdirSync(dir, { withFileTypes: true });
    }
    catch {
        return total;
    }
    for (const entry of entries) {
        const file = node_path_1.default.join(dir, entry.name);
        try {
            if (entry.isDirectory()) {
                total += directorySize(file);
            }
            else if (entry.isFile()) {
                total += node_fs_1.default.statSync(file).size;
            }
        }
        catch { }
    }
    return total;
}
/** Remove one binary payload while preserving independent lock capabilities. */
function removeCacheEntry(entry) {
    const lockDir = `${entry.dir}.lock`;
    let lease = null;
    try {
        lease = (0, acquirePluginBuildLock_1.acquirePluginBuildLock)(lockDir);
        if (lease === null) {
            const observed = (0, inspectPluginBuildLock_1.inspectPluginBuildLock)(lockDir);
            if (observed.state === "abandoned" && observed.fence.protocol === "v3") {
                const current = node_path_1.default.join(PluginBuildLockProtocol_1.PluginBuildLockProtocol.pluginBuildLockProtocolDir(lockDir), PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_CURRENT_DIR);
                const owner = readQualifiedPluginCacheTaskOwner(current, observed.fence.generation);
                // One proven-dead generation may be retired before one acquisition
                // retry. A deadline or missing owner never authorizes GC stealing.
                if (owner !== null &&
                    owner.generation === observed.fence.generation &&
                    PluginBuildLockOwner_1.PluginBuildLockOwner.gone(owner) &&
                    (0, reclaimPluginBuildLock_1.reclaimPluginBuildLock)(lockDir, observed.fence)) {
                    lease = (0, acquirePluginBuildLock_1.acquirePluginBuildLock)(lockDir);
                }
            }
        }
        if (lease === null ||
            pluginCacheEntryHasLiveV2Build(entry) ||
            pluginCacheEntryHasUnfinishedRetiredTask(lockDir) ||
            PluginBinaryUse_1.PluginBinaryUse.hasLiveOwners(entry.dir)) {
            return false;
        }
        SourceNativeRetirement_1.SourceNativeRetirement.assertReleasable(PluginBuildLockProtocol_1.PluginBuildLockProtocol.pluginBuildLockProtocolDir(lockDir));
        node_fs_1.default.rmSync(entry.dir, { recursive: true, force: true });
        if (node_fs_1.default.existsSync(entry.dir))
            return false;
        return true;
    }
    catch {
        // Failed acquisition or native sharing errors defer optional eviction.
        return false;
    }
    finally {
        if (lease !== null) {
            try {
                (0, releasePluginBuildLock_1.releasePluginBuildLock)(lockDir, lease);
            }
            catch {
                // Preserve generation history; never remove a successor to force GC.
            }
        }
    }
}
/**
 * Reclaim v3 tombstones only when their owner and every registered observer are
 * provably gone. Missing, malformed or unreadable ownership is retained. v2 has
 * no observer registry and cannot supply this proof.
 */
function pruneRetiredLockGenerations(root) {
    let names;
    try {
        names = node_fs_1.default.readdirSync(root);
    }
    catch {
        return;
    }
    for (const name of names) {
        if (!name.endsWith(".lock.v3"))
            continue;
        const protocolRoot = node_path_1.default.join(root, name);
        if (!isOrdinaryCacheChild(root, protocolRoot))
            continue;
        const retired = node_path_1.default.join(protocolRoot, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_RETIRED_DIR);
        if (!isOrdinaryCacheChild(protocolRoot, retired))
            continue;
        let tombstones;
        try {
            tombstones = node_fs_1.default.readdirSync(retired);
        }
        catch {
            continue;
        }
        for (const tombstone of tombstones) {
            const location = node_path_1.default.join(retired, tombstone);
            if (!isOrdinaryCacheChild(retired, location))
                continue;
            const owner = readQualifiedPluginCacheTaskOwner(location, tombstone);
            if (owner === null || !PluginBuildLockOwner_1.PluginBuildLockOwner.gone(owner))
                continue;
            const observers = node_path_1.default.join(location, PluginBuildLockProtocol_1.PluginBuildLockProtocol.PLUGIN_BUILD_LOCK_OBSERVERS_DIR);
            let allObserversGone = true;
            try {
                if (!isOrdinaryCacheChild(location, observers)) {
                    // Absence is the valid no-observer state. A present alias or a
                    // nonordinary entry cannot prove that registered observers are gone.
                    node_fs_1.default.lstatSync(observers);
                    continue;
                }
                for (const observer of node_fs_1.default.readdirSync(observers)) {
                    const observerDirectory = node_path_1.default.join(observers, observer);
                    if (!isOrdinaryCacheChild(observers, observerDirectory)) {
                        allObserversGone = false;
                        break;
                    }
                    const holder = PluginBuildLockOwner_1.PluginBuildLockOwner.read(observerDirectory);
                    if (holder === null || !PluginBuildLockOwner_1.PluginBuildLockOwner.gone(holder)) {
                        allObserversGone = false;
                        break;
                    }
                }
            }
            catch (error) {
                allObserversGone = error.code === "ENOENT";
            }
            if (!allObserversGone)
                continue;
            if (SourceNativeRetirement_1.SourceNativeRetirement.isProtected(protocolRoot))
                continue;
            try {
                node_fs_1.default.rmSync(location, { recursive: true, force: true });
            }
            catch {
                // Left for the next pass.
            }
        }
    }
}
/** Require an ordinary immediate physical child before tombstone traversal. */
function isOrdinaryCacheChild(parent, child) {
    try {
        const stats = node_fs_1.default.lstatSync(child);
        return (stats.isDirectory() &&
            !stats.isSymbolicLink() &&
            node_path_1.default.dirname(node_fs_1.default.realpathSync.native(child)) === parent);
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=prunePluginCacheRoot.js.map