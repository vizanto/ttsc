import fs from "node:fs";
/**
 * Per-phase filesystem observation memo for host-input hashing and physical
 * path resolution.
 *
 * Within one synchronous load or verification phase, each candidate path is
 * observed with at most one `lstatSync`. A native regular-file directory entry
 * can supply the same kind and spelling in a warm batch. An absent path
 * (`ENOENT` or `ENOTDIR`) answers both its content hash (`null`) and physical
 * path (`null`), a regular file hashes its guarded read without a separate path
 * `statSync`, a present non-symlink directory gets the fixed directory marker
 * without reading children, and a symlink follows native `statSync` and
 * `realpathSync.native`.
 *
 * A descendant whose ancestor was already observed in the same phase as missing
 * (`ENOENT` or `ENOTDIR`) or as a non-symlink non-directory short-circuits to
 * `null` for both hash and realpath with zero syscalls. A symlink parent never
 * short-circuits its descendants. This relies on the same one-consistent-phase
 * premise as #1900's per-phase observation memo: sequential observations within
 * one synchronous phase are not an atomic snapshot, and the caller drops the
 * phase memo when that phase ends so later phases observe filesystem changes
 * afresh.
 *
 * A few positive leaves resolve directly with `fs.realpathSync.native`. Larger
 * selections can share a physical parent and a directory scan bounded by the
 * number of known leaves. Exact matches can end the scan early. Recovering case
 * aliases requires a complete listing.
 *
 * @evidence contracts/common.md#principled-implementation Absent paths map ENOENT and ENOTDIR from one lstat to null hash and null realpath; present files, directories and symlinks preserve exact content-hash and native physical-path semantics, only confirmed non-symlink non-directory or missing ancestors short-circuit descendants within one phase, and case folding applies only to unambiguous ASCII-to-ASCII matches.
 * @evidence contracts/common.md#clear-and-simple-design One phase owner coordinates lstat kind, content hashes, physical targets, ancestor realpaths and directory listings so hashHostInputPaths and realpathHostInputPaths share observations without duplicating filesystem rules.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Symlink parents never short-circuit descendants, lexical leaf basenames never replace on-disk spelling, non-ASCII or ambiguous folds and unreadable listings fall back to native realpathSync.native, and nothing is cached in module state across phases.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the lstat-sharing rule, absent-parent short-circuit boundary, one-consistent-phase premise, phase-end drop requirement and exact on-disk casing protocol.
 * @evidence contracts/portability.md#os-neutral-implementation Native path and fs operations handle POSIX and Windows links, case aliases, lookup failures and directory streams. POSIX byte paths use lossless realpath witnesses and skip the string directory-listing shortcut.
 * @evidence contracts/performance.md#efficient-algorithms Absent paths reuse lstat and ancestor evidence. Sparse positive paths resolve directly. A batch shares parent realpath and scans at most four entries per known leaf plus a completeness probe before falling back.
 * @evidence contracts/performance.md#reuse-equivalent-work Observations are shared only through an explicit caller-owned Phase instance within one synchronous load or verification phase and are dropped when that phase ends; separate phases observe the filesystem afresh.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Phase maps keep the names of a completed listing or the bounded prefix containing every requested exact name. Exhausted and failed scans discard their entries. Open directory handles close before return.
 */
export declare namespace HostInputObservationPhase {
    const PHASE_BRAND: unique symbol;
    export const DIRECTORY_HASH: string;
    type LstatKind = "missing" | "non-directory" | "other" | "directory" | "symlink" | "error";
    interface DirectoryListing {
        readonly exact: ReadonlyMap<string, fs.Dirent>;
        readonly complete: boolean;
        lower?: ReadonlyMap<string, string | null>;
    }
    /**
     * Caller-owned observation state for one synchronous verification phase.
     *
     * Drop this object as soon as the phase ends; reusing it across a read,
     * resolution, subprocess, build, retry or yield would mask mutations.
     *
     * @evidence contracts/common.md#principled-implementation Holds exact per-phase lstat classifications, content hashes, physical targets and ancestor canonicalizations for one consistent phase.
     * @evidence contracts/common.md#clear-and-simple-design Groups all phase-scoped maps in one typed record branded against plain Map arguments.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Carries only observations made in this phase and never persists across loads.
     * @evidence contracts/common.md#meaningful-documentation Documents the caller's phase-end disposal requirement.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation A record type performs no native operation; namespace operations handle native boundaries.
     * @evidenceExclude contracts/performance.md#efficient-algorithms A record type executes no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Reuse scope is defined by create and the observation operations.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Owned by the caller for one synchronous phase.
     */
    export interface Phase {
        readonly [PHASE_BRAND]: true;
        readonly hashes: Map<string, string | null>;
        readonly realpaths: Map<string, string | null>;
        readonly lstats: Map<string, LstatKind>;
        readonly directoryRealpaths: Map<string, string | null>;
        readonly directoryEntries: Map<string, DirectoryListing | null>;
        readonly ordinaryLeaves: Map<string, string[]>;
    }
    /**
     * Create an empty observation memo for one synchronous phase.
     *
     * @evidence contracts/common.md#principled-implementation Starts every phase with empty maps so no prior phase's filesystem observation leaks into the new phase.
     * @evidence contracts/common.md#clear-and-simple-design Single factory produces a branded Phase record.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Allocates fresh per-phase maps rather than returning shared module state.
     * @evidence contracts/common.md#meaningful-documentation States single-phase factory purpose.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Allocates JavaScript Maps with no native boundary.
     * @evidence contracts/performance.md#efficient-algorithms Constant-time allocation of empty phase maps.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Creates a fresh empty phase; sharing happens across calls given this instance.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Returned object is caller-owned and holds no handles.
     */
    export function create(): Phase;
    /**
     * Type guard distinguishing a {@link Phase} from a plain `Map` or legacy
     * hash/realpath map pair.
     *
     * @evidence contracts/common.md#principled-implementation Uses a private module symbol so arbitrary objects cannot masquerade as a Phase.
     * @evidence contracts/common.md#clear-and-simple-design One predicate lets mappers accept either a Phase or legacy Map cleanly.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Checks an unforgeable symbol brand rather than duck-typing Map properties.
     * @evidence contracts/common.md#meaningful-documentation States exact discrimination purpose.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Pure JavaScript symbol check.
     * @evidence contracts/performance.md#efficient-algorithms Constant-time property check.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Stateless type guard.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Retains nothing.
     */
    export function isPhase(value: unknown): value is Phase;
    /**
     * Observe and memoize the content hash of a resolved path within `phase`.
     *
     * @evidence contracts/common.md#principled-implementation Reuses one lstat per path: missing paths record null for both hash and realpath, non-symlink directories return the fixed directory digest, non-symlink files hash their bytes without an extra statSync, and symlinks follow statSync as before.
     * @evidence contracts/common.md#clear-and-simple-design Shares lstat classification and absent-parent short-circuiting with realpath observation.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Follows symlinks with statSync rather than trusting link metadata, and returns null on unreadable paths without fabricating digests.
     * @evidence contracts/common.md#meaningful-documentation States resolved-path input and phase-scoped memoization.
     * @evidence contracts/portability.md#os-neutral-implementation Native fs.lstatSync, fs.statSync and fs.readFileSync handle host path and link semantics.
     * @evidence contracts/performance.md#efficient-algorithms Zero syscalls on repeat lookup or absent/non-directory ancestor hit; one lstatSync on independent absent paths and non-symlink directories. A regular file has a guarded descriptor read, and a link first supplies the reached kind by stat.
     * @evidence contracts/performance.md#reuse-equivalent-work Shares lstat and hash results within the caller-owned phase only.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Stores one hash string or null in phase.hashes; synchronous file reads close their descriptors before returning.
     */
    export function hash(resolved: string, phase: Phase): string | null;
    /**
     * Observe and memoize the physical identity of a resolved path within
     * `phase`, preserving native realpath bytes when UTF-8 cannot carry them.
     *
     * @evidence contracts/common.md#principled-implementation Proved absences return null, native realpath resolves unqualified leaves, and a bounded listing supplies exact on-disk names. Resolving case aliases requires a complete listing.
     * @evidence contracts/common.md#clear-and-simple-design Shares lstat classification and absent-parent short-circuiting with hash observation while caching ancestor realpaths and directory listings per phase.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Never constructs a physical path from the lexical leaf basename; symlink leaves and unreadable or ambiguous listings always delegate to fs.realpathSync.native.
     * @evidence contracts/common.md#meaningful-documentation States byte-identical native realpath semantics and phase-scoped memoization.
     * @evidence contracts/portability.md#os-neutral-implementation Native canonicalization and directory entries preserve link behavior and physical spelling on each host.
     * @evidence contracts/performance.md#efficient-algorithms Repeated or proved-absent lookups issue no syscall; sparse positives use one native realpath after lstat, and shared parents have a listing budget proportional to observed leaves.
     * @evidence contracts/performance.md#reuse-equivalent-work Shares lstat, realpath, ancestor realpath and directory listing results only within the caller-owned phase.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Retained maps belong to the caller-owned Phase and are dropped when the phase ends; synchronous filesystem calls hold no open handles.
     */
    export function realpath(resolved: string, phase: Phase): string | null;
    /**
     * Start a warm proof's positive file observations together. The record
     * selects candidates for a bounded scan when native open can refuse links.
     * Windows hashes files before observing their grouped physical paths.
     *
     * @evidence contracts/common.md#principled-implementation Recorded positive paths select directory batches. A guarded read and requalified parent and leaf establish each retained content and physical observation.
     * @evidence contracts/common.md#clear-and-simple-design Uses the phase's bounded scan and memo while leaving hashes and aliases to their existing observations.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing, ambiguous, nonregular or unlisted entries retain individual native observation.
     * @evidence contracts/common.md#meaningful-documentation Names the profiling hint and the evidence that can replace per-file metadata calls.
     * @evidence contracts/portability.md#os-neutral-implementation Native dirents and parent realpath provide the filesystem spelling and kind.
     * @evidence contracts/performance.md#efficient-algorithms Groups recorded positives by their parents and scans only groups that meet the bounded-lane threshold. Each confirmed plain file saves an independent lstat.
     * @evidence contracts/performance.md#reuse-equivalent-work Later hash and realpath observations within this phase use the confirmed native entry.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Groups die with the call and the phase owns the bounded native observations until it settles.
     */
    export function observeRecordedFiles(recorded: Readonly<Record<string, string | null>>, hashes: Readonly<Record<string, string | null>>, phase: Phase): void;
    /**
     * Qualify exact siblings before individually hashing a fresh batch. A
     * successful guarded read and current path qualification are required to use
     * a dirent as a paired content and physical observation.
     *
     * @evidence contracts/common.md#principled-implementation A sufficiently large requested group nominates a bounded listing when native open can refuse links. An exact regular dirent, a guarded read and a rechecked parent establish its hash, kind and physical spelling in one phase.
     * @evidence contracts/common.md#clear-and-simple-design The batch hash caller provides the candidate population, and the phase owns all native observations and fallback state.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Sparse, linked, unlisted and unreadable entries keep their individual native observations. Enumeration alone establishes no file's content or searchability.
     * @evidence contracts/common.md#meaningful-documentation Describes the fresh phase and the successful read requirement.
     * @evidence contracts/portability.md#os-neutral-implementation Native dirents and lossless physical parent identity establish exact spelling. Potentially lossy names bypass the listing shortcut.
     * @evidence contracts/performance.md#efficient-algorithms Groups distinct candidate names by parent and skips sparse groups. Each eligible group uses a bounded scan and rechecks its parent. Windows hashes before grouping physical lookups instead of running a second cold scan.
     * @evidence contracts/performance.md#reuse-equivalent-work Fresh phases alone plan batches. Warm or partially observed phases keep their existing observations.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Grouping is call-local, and the scanner closes before file reads. Only observations survive in the caller's phase.
     */
    export function hashKnownFiles(files: readonly string[], phase: Phase): void;
    export {};
}
