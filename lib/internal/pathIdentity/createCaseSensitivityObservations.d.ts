import type { FilesystemPathIdentityOperations } from "./FilesystemPathIdentityOperations";
/**
 * Create one unit of work's directory case-policy observations: a function that
 * answers whether a directory's names are case-sensitive, asking the filesystem
 * once per directory for as long as the unit keeps it.
 *
 * An identity context memoizes case answers for itself, but a unit of work that
 * creates several contexts, such as one watch decision, asked each directory
 * once per context. On Windows an inconclusive directory, one that is empty or
 * whose names carry no ASCII case, costs an `fsutil` process per question, and
 * one decision asked the same directory up to seventeen times
 * (samchon/ttsc#1742). Contexts created with this function as their
 * `caseSensitive` operation share its answers.
 *
 * The answers are observations of the moment they were asked, like a context's
 * own. The unit's owner chooses their lifetime; a later unit creates new
 * observations rather than reusing these. A directory's flag can change while
 * it is empty, so an answer outliving its unit could be stale.
 *
 * Unavailable evidence is `undefined`: an unreadable directory, a failed query,
 * or a platform without a read-only probe for an inconclusive directory. Only
 * observed insensitivity permits ASCII folding.
 *
 * @param operations Replaceable filesystem primitives; omitted members use the
 *   host's own.
 * @evidence contracts/common.md#principled-implementation Alternate-name observations decide first; a rejected alternate is conclusive only while its original exists. Darwin walks same-device names for its volume-wide policy and Windows asks fsutil's read-only per-directory flag. Failed observation stays unknown.
 * @evidence contracts/common.md#clear-and-simple-design One returned function owns the probe and its per-unit memo; identity resolution stays with the contexts that call it.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No answer is inferred from the OS name, and no answer is carried beyond the unit that observed it.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain sharing, lifetime, the empty-directory hazard and unknown evidence, with tags separated.
 * @evidence contracts/portability.md#os-neutral-implementation Native realpath, lstat and readdir observe alternate names; darwin and win32 select their read-only volume or directory probes, and the platform's path dialect keys the memo.
 * @evidence contracts/performance.md#efficient-algorithms A miss enumerates the directory's immediate entries and stops at the first conclusive alternate; darwin can walk same-device ancestors and Windows can launch directory and volume fsutil queries. A hit is one map lookup.
 * @evidence contracts/performance.md#reuse-equivalent-work Every context of one unit shares each directory's answer, so a unit asks the filesystem once per directory instead of once per context.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The memo holds one entry per queried directory without eviction for the unit's lifetime; releasing the returned function releases it. Probes hold no handle after returning, and a Windows query has no explicit timeout.
 */
export declare function createCaseSensitivityObservations(operations?: Partial<Pick<FilesystemPathIdentityOperations, "lstat" | "platform" | "readdir" | "realpath">>): (directory: string) => boolean | undefined;
