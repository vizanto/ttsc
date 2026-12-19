/**
 * Require the selected source to exist and retain descriptor-path guidance.
 *
 * @evidence contracts/common.md#principled-implementation Actual filesystem existence determines admission; the unchanged diagnostic explains the supported factory-context alternatives when a descriptor path is absent.
 * @evidence contracts/common.md#clear-and-simple-design One path probe owns this preflight decision; Go module/package classification remains the following loader operation.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Uses the real selected source path and filesystem rather than filenames or a fabricated loader result.
 * @evidence contracts/common.md#meaningful-documentation The owning headline and retained diagnostic explain how callers correct a missing path.
 *
 * @evidence contracts/portability.md#os-neutral-implementation Accepts the caller-selected native path directly at fs.existsSync; diagnostic path spelling is retained and no slash assumptions or shell operations are introduced.
 * @evidence contracts/performance.md#efficient-algorithms One native existence probe avoids source-tree traversal; absent-path diagnostics copy source and label text plus fixed guidance, so cost/storage include native path and supplied label lengths.
 * @evidence contracts/performance.md#reuse-equivalent-work The operation reobserves caller-owned filesystem state per request because a previous absence or presence does not establish continued validity.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The synchronous existence query opens no source stream and this guard retains no cache, handle or historical presence answer; a thrown diagnostic transfers to its caller.
 */
export declare function requirePluginSource(source: string, label: string): void;
