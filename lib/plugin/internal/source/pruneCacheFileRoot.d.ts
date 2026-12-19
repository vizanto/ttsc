import type { IPluginCachePruneOptions } from "./IPluginCachePruneOptions";
/**
 * Opportunistically bound a part of the cache root whose entries are single
 * files: the descriptor evaluations under `descriptors/`, the capability
 * answers under `capabilities/`, the plugin content identities under
 * `identities/`, the plugin-load answers under `answers/`, and the lowered
 * orphan sources under `ttsx-orphan/`. The runtime builds under
 * `runtime-builds/` are files too, except the builds a ttsx run parked in a
 * `<key>.pending` directory: each is one entry of all its files' bytes, which
 * leaves by a rename into the store's trash. The variable sets a build identity
 * registered in its `<identity>.environment` directory are one file entry each,
 * and a directory they all left is removed. A build identity's admission lock
 * `<identity>.lock` that nobody has taken for the entry age is removed once it
 * holds nothing: no generation, and no tombstone a live fence still guards. A
 * `<key>.pending` container whose parked builds all left is removed after the
 * same age.
 *
 * The policy is the plugin cache's (`CachePrunePolicy`). An entry's last use is
 * its modification time: a write sets it, and every hit records a use by
 * setting it again (`recordCacheFileUse`), improving its recent-use priority
 * under the collection policy rather than pinning it indefinitely. A writer
 * publishes an entry by renaming a finished staging file over it, so removing
 * an entry can only make a reader miss and compute the answer again, never read
 * a partial one; a staging file a crashed writer left behind is an entry nobody
 * uses, and ages out like one.
 *
 * A part absent or nonordinary at admission is left alone. A pass that gets
 * beyond the interval gate attempts marker publication after eviction; physical
 * path validation does not retain a directory handle against concurrent root
 * replacement. Failures are swallowed, since a collection must never fail the
 * launch that triggered it.
 *
 * @evidence contracts/common.md#principled-implementation Ordinary-root validation selects physical spelling for the pass, subject to that path retaining its identity during later lookups. Age and oldest-first size eviction operate on atomically published answer files, including runtime variable-set files, and on parked build directories retired by one rename, whose removal means a cache miss rather than a partial answer; only an emptied variable-set directory is removed, and a registering writer recreates it, and an admission lock idle for the entry age is removed only by non-recursive rmdir, which refuses held or guarded state; no directory handle freezes the root against concurrent replacement.
 * @evidence contracts/common.md#clear-and-simple-design Admission, age eviction, fresh accounting and size eviction are separate phases, followed by emptied variable-set and idle lock or parked-container removal and one retry marker publication.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Layout-independent file metadata drives reclamation; failures are tolerated because cache availability is optional, not hidden to fabricate a computed answer.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain payloads, hit-touch metadata, atomic publication and failure behavior under the documentation guidance.
 * @evidence contracts/portability.md#os-neutral-implementation lstat rejects aliased root leaves at admission, and later paths use the observed physical root instead of the original ancestor alias. Native per-file removal handles sharing restrictions without shell assumptions; physical spelling is not an ongoing object-identity pin.
 * @evidence contracts/performance.md#efficient-algorithms Two metadata scans, including one listing and lstat per file below each parked build and each variable-set directory, plus one listing and rmdir attempt per variable-set directory and one lstat and at most two rmdir attempts per lock directory or parked container, and optional numeric timestamp sorting cost O(entries log entries), with temporary metadata and filename/path text scaling with admitted entries. Root validation and native metadata operations add path work, and interval-marker reading/encoding costs its text bytes; cached answer payload bytes are not read.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Answer equivalence is established by owning readers and producer keys, not eviction.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources Thirty-day age and 2 GiB-triggered LRU target historical state, and idle admission locks and emptied parked containers leave after the same age; all entries used within the protection window and failed deletions can exceed the budget until later retry.
 */
export declare function pruneCacheFileRoot(root: string, options?: Omit<IPluginCachePruneOptions, "protectedEntries">): void;
