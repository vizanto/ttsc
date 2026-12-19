import type { IGoBuildCachePruneOptions } from "./IGoBuildCachePruneOptions";
/**
 * Attempt byte-policy eviction of selected ordinary Go cache files.
 *
 * A maintenance intent blocks new build leases. If any existing lease remains,
 * maintenance yields without object eviction; coordination metadata can still
 * change. A later invocation may retry after normal admission checks. Only
 * ordinary files immediately inside Go's two-hex buckets enter accounting;
 * nested executable-cache directories, other kinds, coordination metadata and
 * Go's trim marker are outside this byte policy. Missing observations or failed
 * removals can leave actual storage above its thresholds without a hard bound.
 *
 * Pending, unknown or malformed native guards skip eviction regardless of lease
 * heartbeat age. Shared-cache admission remains independent of this deletion
 * protection. Older versions do not cooperate with native guards.
 *
 * @evidence contracts/common.md#principled-implementation A published maintenance intent precedes the live-lease check, so builders and deletion coordinate over the same owned physical root before object eviction.
 * @evidence contracts/common.md#clear-and-simple-design Admission, lease exclusion, eviction and marker publication occur in order; finally invokes intent finish, whose completion/removal remain best-effort.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Go bucket spelling follows its object-cache layout; missing heartbeat startup yields instead of assuming exclusion.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain lease exclusion and which populations are outside the byte policy; inline prose explains delayed over-budget retry.
 * @evidence contracts/portability.md#os-neutral-implementation Observed ordinary-root spelling, native Dirents and per-file removals avoid shell operations and OS-default identity assumptions; sequential metadata checks do not pin later pathnames.
 * @evidence contracts/performance.md#efficient-algorithms Listing includes root/bucket entries and their names; selected-file native stats and two O(N log N) numeric sorts account for N observed files without reading payload bytes. Arrays/Sets retain path text and metadata. Root validation, marker bytes, lease-record scans and heartbeat startup add delegated native/JSON costs; inaccessible observations can undercount rather than certify total disk usage.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Go establishes object equivalence; maintenance chooses eviction rather than reusable computation identity.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources Default 8 GiB triggers removal toward 6 GiB of accounted files, with a target-sized metadata-recent reserve. Live/unknown leases, missing observations, excluded kinds and failed deletion prevent a hard disk bound. Finally calls intent finish; ordinary synchronous callers do not join refresher termination, while opted-in owners join tracked exit/close and receive failures. Native guards can retain inputs without an age bound; record cleanup can fail; marker pacing requires another invocation and does not schedule maintenance itself.
 */
export declare function pruneGoBuildCacheRoot(root: string, options?: IGoBuildCachePruneOptions): void;
