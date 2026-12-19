/**
 * Requalify runtime runs, build storage and trash before mutation. Existing
 * directories must keep their ordinary physical spelling and remain outside
 * current project boundaries.
 *
 * @evidence contracts/common.md#principled-implementation The ordinary index and run use exact native identities. Project markers and selected roots are checked at the run, where ownership can change after cache selection.
 * @evidence contracts/common.md#clear-and-simple-design System callers share one optional mutation guard across claim and cleanup. Explicit cache callers retain their own policy.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A former owner record cannot authorize an alias, a project tree or an unobservable run.
 * @evidence contracts/common.md#meaningful-documentation Describes current qualification and the absent-run claim case.
 * @evidence contracts/portability.md#os-neutral-implementation Native lstat and lossless realpath distinguish ordinary POSIX and Windows directories from links and junctions.
 * @evidence contracts/performance.md#efficient-algorithms Native probes and project ancestry checks examine only the nominated path and its ancestors.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A later mutation needs current evidence.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The predicate writes nothing and acquires no handle.
 */
export declare function systemRuntimeRunCanChange(directory: string, runtimeRoot: string, projectRoots: readonly string[]): boolean;
