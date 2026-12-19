import type { CapturedProcessOutput } from "./CapturedProcessOutput";
/**
 * Acquire two private files and descriptors for a child's output.
 *
 * File descriptors avoid spawnSync's piped maxBuffer ceiling. Reading after
 * exit still allocates complete output and is subject to filesystem, Buffer and
 * string limits; file capture does not make output unbounded.
 *
 * The directory is per-call, so ordinary concurrent captures use separate
 * destinations. A descriptor child with a selected record root captures below
 * its existing identities directory, keeping a project-root TEMP from changing
 * the missing-input proof during evaluation. A source-plugin build can instead
 * supply its own capture directory inside its held cache lock. Other callers
 * use system temp outside project boundaries. A refused descriptor record
 * parent falls back to system temp, while a lock-owned directory must succeed.
 * A null project root identifies a command that reads no project. Marked
 * project directories are still excluded from system temp selection.
 *
 * This is not held-directory protection against namespace mutation. Descriptor
 * acquisition failures attempt rollback; cleanup failures are suppressed, and
 * the temp creator can leave an unclaimed postflight allocation. The caller
 * owns the returned capture and must dispose it after reading; read failures
 * propagate, while disposal is idempotent and cleanup is best effort.
 *
 * @evidence contracts/common.md#principled-implementation Precreated files receive exact child stream bytes through inherited descriptors. An explicit directory is exclusively created within the calling build's held cache lock and has no fallback. A refusal at the descriptor's automatic identities directory can fall back to qualified system temp. Decoding happens on read, and I/O errors cannot masquerade as empty successful output.
 * @evidence contracts/common.md#clear-and-simple-design One capture owns two descriptors and their private directory. The shared record-parent selector checks the descriptor's existing cache before allocation; acquisition rollback and disposal share cleanup helpers.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Supported Node filesystem and descriptor APIs capture diagnostics without foreign mutation, expected-output substitution or an arbitrary output ceiling; an absent or invalid private root does not invent a cache.
 * @evidence contracts/common.md#meaningful-documentation Separate purpose, placement, limits and ownership paragraphs explain the descriptor-only placement and actual failure effects rather than claiming unlimited output.
 * @evidence contracts/portability.md#os-neutral-implementation The shared selector confirms an ordinary physical identities child through native realpath and link-preserving stat; canonical temporary-directory ownership and path.join represent native paths. Removal remains best effort because inherited Windows handles may keep files live.
 * @evidence contracts/performance.md#efficient-algorithms Record and system parent qualification inspect the supplied roots and candidate ancestors. A permission refusal can try another qualified location before opening the two capture files. Parent/path text and native lookups contribute cost. Reading B bytes and optional decoding allocate complete raw/output text in O(B) storage, with no output-byte quota.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each child requires independent effectful output destinations; sharing prior captures would mix bytes and ownership rather than reuse equivalent work.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources One accepted directory and two descriptors transfer to the capture until disposal. Acquisition rollback/disposal attempt close/removal; errors are suppressed, so closure and file reclamation can remain unconfirmed. Disposal marks itself consumed before cleanup and does not retry; caller-reachable capture closures retain path/state references until discarded. Output bytes are uncapped here.
 */
export declare function captureProcessOutput(env?: NodeJS.ProcessEnv, ownedDirectory?: string, projectRoot?: string | null, additionalProjectRoots?: readonly string[]): CapturedProcessOutput;
