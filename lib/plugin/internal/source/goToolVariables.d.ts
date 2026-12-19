/**
 * Environment fingerprint of a Go reading recorded for later processes.
 *
 * The fingerprint uses the caller's environment before the launcher assigns
 * Go's private scratch paths, and leaves those variables out
 * (`GO_TOOL_SCRATCH_VARIABLES`): every tool receives ttsc's own scratch for
 * them, so the caller's values, such as the per-compile temporary directory
 * `@ttsc/unplugin` assigns, cannot change an answer. It also excludes ttsc's
 * per-run channels and reporting switches. Setting
 * `TTSC_CACHE_IGNORE_GO_LAUNCH_ENV=1` excludes the listed launch variables from
 * recorded Go tool queries. Use it when the Go tool, wrappers and downstream
 * toolchains return the same answers as those variables change. The opt-in only
 * changes the cache key.
 *
 * @param env Effective environment of the Go invocation.
 * @returns Hex SHA-256 of the name-ordered variables.
 * @evidence contracts/common.md#principled-implementation Other than ttsc's own per-run controls and the scratch variables every tool receives from ttsc instead, all variables are keyed by default. Only an explicit assertion of toolchain independence excludes the named launch variables.
 * @evidence contracts/common.md#clear-and-simple-design This projection owns the Go-specific opt-in and shares ttsc's per-run exclusions with the existing runtime projection.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Arbitrary environment values remain keyed and the opt-in never changes the environment passed to tools.
 * @evidence contracts/common.md#meaningful-documentation Native prose states what is keyed, what is left out and why.
 * @evidence contracts/portability.md#os-neutral-implementation The shared native-name merger normalizes aliases on Windows and keeps case-sensitive names on POSIX.
 * @evidence contracts/performance.md#efficient-algorithms One sort and one pass over the variables.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A pure projection coordinates no shared work.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
 */
export declare function goToolVariables(env: NodeJS.ProcessEnv): string;
