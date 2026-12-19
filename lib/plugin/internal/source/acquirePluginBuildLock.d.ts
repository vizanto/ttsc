import type { PluginBuildLockLease } from "./PluginBuildLockLease";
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
export declare function acquirePluginBuildLock(lockDir: string): PluginBuildLockLease | null;
