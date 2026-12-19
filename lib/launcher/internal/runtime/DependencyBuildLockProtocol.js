"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DependencyBuildLockProtocol = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const HeldTerminationSignals_1 = require("../../../internal/HeldTerminationSignals");
const retireLockDirectory_1 = require("../../../internal/retireLockDirectory");
const DependencyBuildGeneration_1 = require("./DependencyBuildGeneration");
const RuntimeFilesystem_1 = require("./RuntimeFilesystem");
const isLocalProcessGone_1 = require("./isLocalProcessGone");
/**
 * The on-disk layout of the fenced dependency-build lock, and the one operation
 * that frees it.
 *
 * `<lockDir>/current` is the held generation: a directory carrying its id and
 * its owner. It is only ever freed by renaming it to its deterministic
 * tombstone `<lockDir>/retired/<generation>`, so a late or duplicate retire of
 * an old generation finds the tombstone occupied and fails instead of moving a
 * successor under a stable cooperative namespace, noncolliding generation
 * identities and retained tombstones for outstanding fences. The protocol does
 * not authenticate a supplied identifier or pin the namespace with a filesystem
 * handle. This mirrors the source-plugin lock protocol.
 *
 * A fence outlives its generation only in two hands: the holder's lease, which
 * release consumes once, and an observer's abandoned fence, which the observer
 * records inside the generation before acting on it. Retirement moves those
 * records into the tombstone, so the set of fences a tombstone still guards is
 * closed and recorded. A tombstone is collected once that set is provably
 * empty, which keeps history bounded by the processes still alive.
 *
 * @evidence contracts/common.md#principled-implementation Deterministic per-generation tombstones reject duplicate or stale retirement under the cooperative namespace, noncollision and retained-history premises; the identifier is not independently authenticated. Collection removes a tombstone only once its holder and every recorded observer are provably gone, the same proof the source-plugin collector requires.
 * @evidence contracts/common.md#clear-and-simple-design One namespace owns lock layout, record grammar, observer registration, retirement and collection, leaving acquisition and observation to their distinct operations.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Retirement uses the supported atomic rename protocol rather than clearing current recursively or inferring authority from a timeout alone; collection never treats tombstone age as proof that a fence is unusable.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains current and retired roles, the two fence holders and the collection proof; constants describe policy units and individual functions document their effects.
 * @evidence contracts/portability.md#os-neutral-implementation Node path/fs represent the native lock layout; shared retireLockDirectory classifies missing or occupied destinations and Windows refusals eligible for retry after a sibling probe. That sample does not prove a peer holds the source, and namespace stability remains a cooperative caller premise.
 *
 * @evidenceExclude contracts/performance.md#efficient-algorithms This namespace groups layout and operations; the retirement and duration functions explain their own costs.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The namespace has no completed computation cache; build sharing belongs to the lock's caller.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The grouping does not independently acquire resources; retirement states tombstone lifetime and release limitations.
 */
var DependencyBuildLockProtocol;
(function (DependencyBuildLockProtocol) {
    /** Directory name of the held generation inside the lock directory. */
    DependencyBuildLockProtocol.DEP_BUILD_LOCK_CURRENT_DIR = "current";
    /** Directory holding one tombstone per retired generation. */
    DependencyBuildLockProtocol.DEP_BUILD_LOCK_RETIRED_DIR = "retired";
    /** File inside a generation directory holding its hex id. */
    DependencyBuildLockProtocol.DEP_BUILD_LOCK_GENERATION_FILE = "generation";
    /**
     * Directory inside a generation holding one record per process that observed
     * it abandoned and may still retire it with that fence.
     */
    DependencyBuildLockProtocol.DEP_BUILD_LOCK_OBSERVERS_DIR = "observers";
    /**
     * How long one wait of the lock protocol yields: a waiter's poll of the
     * holder, and a retire's wait for a peer's read of the held generation to end
     * (`retireLockDirectory`).
     */
    DependencyBuildLockProtocol.DEP_BUILD_LOCK_POLL_MS = 50;
    /**
     * Elapsed-time policy threshold checked between runtime acquisition attempts;
     * not a native IO or retirement deadline.
     */
    DependencyBuildLockProtocol.DEP_BUILD_LOCK_WAIT_MS = 600_000;
    /** File inside a generation directory recording the holder's pid and host. */
    DependencyBuildLockProtocol.DEP_BUILD_LOCK_OWNER_FILE = "owner.json";
    /**
     * Retire a caller-acquired or observed `generation` by renaming `current`
     * onto its tombstone. With stable cooperative layout, noncolliding ids and
     * retained tombstones, an old fence cannot move a successor. The operation
     * validates spelling but does not reread or authenticate current ownership.
     * Invalid spelling, missing layout or an occupied destination returns false;
     * unexpected filesystem errors propagate. Eligible Windows refusals retry
     * after a sibling probe without an independent retirement deadline. When a
     * collector removed the emptied retired directory between its creation and
     * the rename while `current` still holds this generation, the directory is
     * created again and the rename retried, at most three times.
     *
     * @evidence contracts/common.md#principled-implementation A caller-acquired or observed generation selects its fixed tombstone; an occupied historical destination rejects stale rename under the stable namespace, noncollision and retained-history premises rather than authenticating a supplied string.
     * @evidence contracts/common.md#clear-and-simple-design The operation validates the identifier and prepares retired before delegating one native rename boundary; polling behavior is supplied explicitly to the shared owner.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing layout returns false and unexpected errors propagate; no unconditional deletion bypasses the deterministic destination fence.
     * @evidence contracts/common.md#meaningful-documentation Native prose describes input authority premises, actual false/error branches and sampled Windows retry eligibility instead of certifying current ownership or bounded cleanup.
     * @evidence contracts/portability.md#os-neutral-implementation Node path/fs construct current and destination in the caller's native namespace. The shared helper isolates platform rename errors and sampled Windows retry eligibility; a successful sibling probe does not certify a peer actor or pin the source namespace.
     * @evidence contracts/performance.md#efficient-algorithms Generation validation and path construction scale with supplied text; mkdir and delegated rename/existence/random sibling probe/removal perform native work. Each eligible retry allocates a four-byte wait view and yields 50 milliseconds, with no attempt cap or explicit retired-history scan; recursive probe removal remains delegated work.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Retirement changes generation ownership and cannot reuse a past boolean as authority for a new effect.
     *
     * @evidence contracts/performance.md#bound-retention-and-release-resources Retired generations remain one tombstone each while a holder or recorded observer can still use its fence; collectRetiredGenerations removes them once that is disproved. Eligible retries have no deadline and failed best-effort probe cleanup can leave sibling artifacts; false or a native exception is not a successful release.
     */
    function retireDependencyBuildLock(lockDir, generation) {
        if (!DependencyBuildGeneration_1.DependencyBuildGeneration.isDependencyGeneration(generation)) {
            return false;
        }
        const retiredDir = node_path_1.default.join(lockDir, DependencyBuildLockProtocol.DEP_BUILD_LOCK_RETIRED_DIR);
        const currentDir = node_path_1.default.join(lockDir, DependencyBuildLockProtocol.DEP_BUILD_LOCK_CURRENT_DIR);
        // A collector removes an emptied retired directory, which can happen
        // between its creation here and the rename; that rename is tried again.
        for (let attempt = 0;; ++attempt) {
            try {
                node_fs_1.default.mkdirSync(retiredDir);
            }
            catch (error) {
                if (error.code !== "EEXIST") {
                    if (RuntimeFilesystem_1.RuntimeFilesystem.isMissingPathError(error)) {
                        return false;
                    }
                    throw error;
                }
            }
            if ((0, retireLockDirectory_1.retireLockDirectory)(currentDir, node_path_1.default.join(retiredDir, generation), () => HeldTerminationSignals_1.HeldTerminationSignals.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, DependencyBuildLockProtocol.DEP_BUILD_LOCK_POLL_MS)))
                return true;
            if (attempt === 2 ||
                node_fs_1.default.existsSync(retiredDir) ||
                readGeneration(currentDir) !== generation)
                return false;
        }
    }
    DependencyBuildLockProtocol.retireDependencyBuildLock = retireDependencyBuildLock;
    /**
     * Read the generation id recorded in a generation directory, or `null` when
     * it is missing, unreadable or not a well-formed id.
     *
     * @evidence contracts/common.md#principled-implementation The id is accepted only after the shared generation grammar validates it, so an unreadable or malformed record never names a tombstone or fence.
     * @evidence contracts/common.md#clear-and-simple-design One reader serves inspection and collection; every failure collapses into the single null answer both callers treat as unknown identity.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Read failures are reported as unknown identity rather than guessed from the directory name.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the null cases callers must treat as unknown.
     * @evidence contracts/portability.md#os-neutral-implementation Node path/fs read the record in its native spelling; trimming removes either line ending.
     * @evidence contracts/performance.md#efficient-algorithms One record read and an anchored fixed-width grammar check; record bytes are read before validation without a byte cap.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A generation directory can move between calls, so an earlier read cannot answer a later one.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The synchronous read retains no handle.
     */
    function readGeneration(generationDir) {
        try {
            const generation = node_fs_1.default
                .readFileSync(node_path_1.default.join(generationDir, DependencyBuildLockProtocol.DEP_BUILD_LOCK_GENERATION_FILE), "utf8")
                .trim();
            return DependencyBuildGeneration_1.DependencyBuildGeneration.isDependencyGeneration(generation)
                ? generation
                : null;
        }
        catch {
            return null;
        }
    }
    DependencyBuildLockProtocol.readGeneration = readGeneration;
    /**
     * Read the holder or observer record in `directory`, or `null` when it is
     * missing, unreadable or lacks a host and a positive integer pid.
     *
     * @evidence contracts/common.md#principled-implementation Host and positive integer pid are required before a record can feed a liveness decision; optional generation and start time are kept only when they have their recorded types.
     * @evidence contracts/common.md#clear-and-simple-design One reader parses holder and observer records alike, since both name a process that may still use a fence.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Malformed or unreadable records return null, which every caller treats as a process it cannot prove gone.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the required fields and the null cases.
     * @evidence contracts/portability.md#os-neutral-implementation Node path/fs read the record in its native spelling; the hostname is kept as written for the liveness owner to compare.
     * @evidence contracts/performance.md#efficient-algorithms One record read and one JSON parse; record bytes are read without a byte cap.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A record can move or change between calls, so an earlier read cannot answer a later one.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The synchronous read retains no handle.
     */
    function readOwner(directory) {
        try {
            const parsed = JSON.parse(node_fs_1.default.readFileSync(node_path_1.default.join(directory, DependencyBuildLockProtocol.DEP_BUILD_LOCK_OWNER_FILE), "utf8"));
            if (typeof parsed.hostname !== "string" ||
                typeof parsed.pid !== "number" ||
                !Number.isInteger(parsed.pid) ||
                parsed.pid <= 0)
                return null;
            return {
                hostname: parsed.hostname,
                pid: parsed.pid,
                generation: typeof parsed.generation === "string" ? parsed.generation : undefined,
                startedAt: typeof parsed.startedAt === "string" ? parsed.startedAt : undefined,
            };
        }
        catch {
            return null;
        }
    }
    DependencyBuildLockProtocol.readOwner = readOwner;
    /**
     * Record this process as an observer of `generation` before it acts on an
     * abandoned fence, so the generation's tombstone keeps that fence guarded.
     *
     * The record is written privately and renamed into the held generation's
     * observer directory. Returns whether `current` still holds `generation`
     * afterwards. Generations never return once retired, so a true answer means
     * the record landed in that generation and moves with it into its tombstone.
     * A false answer means it was retired meanwhile; a record that landed in a
     * successor is harmless and is collected once this process exits. Unexpected
     * filesystem errors propagate.
     *
     * @evidence contracts/common.md#principled-implementation The record is published before the fence is returned and the generation is reread afterwards, so retirement either carries the record into the tombstone or the caller re-observes instead of acting.
     * @evidence contracts/common.md#clear-and-simple-design One registration per module and generation; candidate preparation, one atomic rename and one identity recheck define the operation.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A record that missed its generation never authorizes the fence; the caller is told to re-observe instead.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains why the recheck proves placement and what happens to a misplaced record.
     * @evidence contracts/portability.md#os-neutral-implementation Node fs/path publish the record in the native namespace; occupied destinations are classified by errno code and observed existence rather than by platform name.
     * @evidence contracts/performance.md#efficient-algorithms Registration runs only for an abandoned observation; it costs one directory create, an existence check, at most one record write and rename, and one generation read.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each generation needs its own record; the module token is the only value shared across registrations.
     *
     * @evidence contracts/performance.md#bound-retention-and-release-resources Finally removes the private candidate; the published record stays with the generation until collection proves this process gone.
     */
    function registerObserver(lockDir, generation) {
        const generationDir = node_path_1.default.join(lockDir, DependencyBuildLockProtocol.DEP_BUILD_LOCK_CURRENT_DIR);
        const observers = node_path_1.default.join(generationDir, DependencyBuildLockProtocol.DEP_BUILD_LOCK_OBSERVERS_DIR);
        const observer = node_path_1.default.join(observers, OBSERVER_TOKEN);
        try {
            node_fs_1.default.mkdirSync(observers);
        }
        catch (error) {
            if (RuntimeFilesystem_1.RuntimeFilesystem.isMissingPathError(error))
                return false;
            if (error.code !== "EEXIST")
                throw error;
        }
        if (!node_fs_1.default.existsSync(observer)) {
            const candidate = node_path_1.default.join(lockDir, `observer-candidate-${OBSERVER_TOKEN}-${generation}`);
            node_fs_1.default.mkdirSync(candidate);
            try {
                node_fs_1.default.writeFileSync(node_path_1.default.join(candidate, DependencyBuildLockProtocol.DEP_BUILD_LOCK_OWNER_FILE), `${JSON.stringify({ hostname: node_os_1.default.hostname(), pid: process.pid })}\n`, { encoding: "utf8", flag: "wx" });
                try {
                    node_fs_1.default.renameSync(candidate, observer);
                }
                catch (error) {
                    if (RuntimeFilesystem_1.RuntimeFilesystem.isMissingPathError(error))
                        return false;
                    const code = error.code;
                    const occupied = code === "EEXIST" ||
                        code === "ENOTEMPTY" ||
                        ((code === "EACCES" || code === "EPERM") &&
                            node_fs_1.default.existsSync(observer));
                    if (!occupied)
                        throw error;
                }
            }
            finally {
                node_fs_1.default.rmSync(candidate, { force: true, recursive: true });
            }
        }
        return readGeneration(generationDir) === generation;
    }
    DependencyBuildLockProtocol.registerObserver = registerObserver;
    /**
     * Collect the tombstones of `lockDir` whose fences nobody can use any more.
     *
     * A tombstone guards its holder's lease and the fences of the observers it
     * records. `released` names the generation the caller just retired from its
     * own lease; release consumes a lease once, so that holder's fence is spent.
     * Any other holder must be provably gone, and so must every recorded
     * observer. A tombstone is first renamed to a `.collected` name, so the fence
     * disappears in one step, then removed; a removal that fails is finished by a
     * later collection. Records that cannot be read, a remote host, a live or
     * reused pid, and entries that are not ordinary directories all keep their
     * tombstone. Failures never escape.
     *
     * @param lockDir The lock directory whose `retired` history is collected.
     * @param released The generation the caller retired from its own lease.
     * @evidence contracts/common.md#principled-implementation A tombstone is removed only when its holder's lease is spent or its holder is provably gone and every recorded observer is provably gone; retirement closed the observer set, so nobody else can still use the fence.
     * @evidence contracts/common.md#clear-and-simple-design One pass over the retired directory applies the same holder and observer proof to every tombstone; the collected suffix separates proved removal from the proof.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Age never stands in for liveness; unknown records, remote hosts and aliases retain their tombstone.
     * @evidence contracts/common.md#meaningful-documentation Native prose names both fence holders, the spent-lease rule, the retention cases and the two-step removal.
     * @evidence contracts/portability.md#os-neutral-implementation Node lstat/realpath reject links and junctions before traversal; liveness uses the shared host and pid probe, which reports a remote host alive.
     * @evidence contracts/performance.md#efficient-algorithms One directory listing, then per tombstone a few record reads and one process probe per recorded process; history stays bounded by live processes, so the pass stays small.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Liveness changes between passes, so no earlier proof is reused.
     *
     * @evidence contracts/performance.md#bound-retention-and-release-resources Proven tombstones are removed and failed removals are finished by later passes; tombstones of live, remote or unknown processes stay until their owners are proven gone.
     */
    function collectRetiredGenerations(lockDir, released) {
        const retired = node_path_1.default.join(lockDir, DependencyBuildLockProtocol.DEP_BUILD_LOCK_RETIRED_DIR);
        let physical;
        let names;
        try {
            physical = node_fs_1.default.realpathSync.native(retired);
            names = node_fs_1.default.readdirSync(retired);
        }
        catch {
            return;
        }
        for (const name of names) {
            try {
                const location = node_path_1.default.join(retired, name);
                if (COLLECTED.test(name)) {
                    if (isOrdinaryChild(physical, location, name))
                        node_fs_1.default.rmSync(location, { force: true, recursive: true });
                    continue;
                }
                if (!DependencyBuildGeneration_1.DependencyBuildGeneration.isDependencyGeneration(name) ||
                    !isOrdinaryChild(physical, location, name) ||
                    (name !== released && !holderGone(location, name)) ||
                    !observersGone(location))
                    continue;
                const collected = `${location}${COLLECTED_SUFFIX}`;
                node_fs_1.default.renameSync(location, collected);
                node_fs_1.default.rmSync(collected, { force: true, recursive: true });
            }
            catch {
                // Kept for a later collection.
            }
        }
    }
    DependencyBuildLockProtocol.collectRetiredGenerations = collectRetiredGenerations;
    /**
     * Render a millisecond duration for lock diagnostics (`137ms`, `42s`, `9m
     * 3s`). Nonfinite input renders unknown time; subsecond negatives clamp to
     * zero.
     *
     * @evidence contracts/common.md#principled-implementation Finite milliseconds select rounded subsecond text or floored seconds/minutes with a remainder; unknown durations remain explicit instead of producing NaN diagnostic text.
     * @evidence contracts/common.md#clear-and-simple-design Three direct numeric cases express units without locale state or a general formatting framework.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unit thresholds are definition-based constants and do not encode expected lock ages or measurement results.
     * @evidence contracts/common.md#meaningful-documentation Native prose provides units, examples and nonfinite/negative handling for diagnostic callers.
     *
     * @evidenceExclude contracts/portability.md#os-neutral-implementation This numeric string formatter uses no native filesystem or process boundary.
     *
     * @evidence contracts/performance.md#efficient-algorithms Fixed arithmetic and one short string construction require constant operations independent of lock history.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Formatting one supplied duration owns no cross-request computation coordinator.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The formatter retains no duration history or native resource.
     */
    function formatDuration(ms) {
        if (!Number.isFinite(ms)) {
            return "an unknown time";
        }
        if (ms < 1_000) {
            return `${Math.max(0, Math.round(ms))}ms`;
        }
        const seconds = Math.floor(ms / 1_000);
        const minutes = Math.floor(seconds / 60);
        const remainder = seconds % 60;
        return minutes === 0 ? `${seconds}s` : `${minutes}m ${remainder}s`;
    }
    DependencyBuildLockProtocol.formatDuration = formatDuration;
})(DependencyBuildLockProtocol || (exports.DependencyBuildLockProtocol = DependencyBuildLockProtocol = {}));
// Each loaded module records one observer per generation. A random incarnation
// token keeps a reused pid or another worker's module separate.
const OBSERVER_TOKEN = node_crypto_1.default.randomBytes(16).toString("hex");
const COLLECTED_SUFFIX = ".collected";
const COLLECTED = /^[0-9a-f]{32}\.collected$/;
/** Require an ordinary directory that is physically the named child. */
function isOrdinaryChild(physicalParent, child, name) {
    const stats = node_fs_1.default.lstatSync(child, { throwIfNoEntry: false });
    return (stats !== undefined &&
        stats.isDirectory() &&
        !stats.isSymbolicLink() &&
        node_fs_1.default.realpathSync.native(child) === node_path_1.default.join(physicalParent, name));
}
/** Whether the holder recorded in tombstone `name` is provably gone. */
function holderGone(location, name) {
    if (DependencyBuildLockProtocol.readGeneration(location) !== name)
        return false;
    const owner = DependencyBuildLockProtocol.readOwner(location);
    return owner?.generation === name && (0, isLocalProcessGone_1.isLocalProcessGone)(owner);
}
/** Whether every observer recorded in a tombstone is provably gone. */
function observersGone(location) {
    const observers = node_path_1.default.join(location, DependencyBuildLockProtocol.DEP_BUILD_LOCK_OBSERVERS_DIR);
    const stats = node_fs_1.default.lstatSync(observers, { throwIfNoEntry: false });
    if (stats === undefined)
        return true;
    if (!stats.isDirectory() || stats.isSymbolicLink())
        return false;
    const physical = node_fs_1.default.realpathSync.native(observers);
    for (const name of node_fs_1.default.readdirSync(observers)) {
        const observer = node_path_1.default.join(observers, name);
        if (!isOrdinaryChild(physical, observer, name))
            return false;
        const owner = DependencyBuildLockProtocol.readOwner(observer);
        if (owner === null || !(0, isLocalProcessGone_1.isLocalProcessGone)(owner))
            return false;
    }
    return true;
}
//# sourceMappingURL=DependencyBuildLockProtocol.js.map