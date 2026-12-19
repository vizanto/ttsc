import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
/**
 * Suppress complete TypeScript reports repeated by a later project or phase.
 * The caller supplies each original result with its own diagnostic directory.
 * Earlier reports retain their output and each project retains its exit
 * status.
 *
 * @evidence contracts/common.md#principled-implementation A report must match one structured diagnostic and one rendered block. The comparison includes source identity, point, category, code, message chain, rendered excerpt and related locations, and any structured span. Ambiguous or unrecognized output is retained.
 * @evidence contracts/common.md#clear-and-simple-design One collector pairs structured and rendered diagnostics while each producer still owns its relative paths. Workspace checks use it before adding project headers and phase merging uses it before concatenating streams.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts It leaves config and global errors, lint rule reports, incompatible spans and project exit status intact. A matching headline alone cannot suppress a report.
 * @evidence contracts/common.md#meaningful-documentation The description identifies the lifecycle, report order and required path anchor. The filter describes how it handles compiler summaries.
 * @evidence contracts/portability.md#os-neutral-implementation Native paths resolve against the producer's directory and use the shared filesystem identity resolver with best-effort unavailable handling. Reported coordinates and surviving text keep their producer's spelling.
 * @evidence contracts/performance.md#efficient-algorithms A project with candidates indexes its structured headers and scans its two streams, plus one reconstruction of a changed stream. Maps and sets avoid cross-project pairwise report comparisons. Cost includes output and diagnostic text, key hashing and filesystem identity lookup.
 * @evidence contracts/performance.md#reuse-equivalent-work A cycle shares path observations and the identities of reports it has already seen. A new cycle builds fresh state without storing filtered results in a resident project cache.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The collector retains its identity keys and path observations for a workspace cycle or pair of phases. Arrays and indexes are temporary and grow with each report, without a fixed byte ceiling.
 */
export declare class CompilerDiagnosticReports {
    private readonly files;
    private readonly seen;
    /**
     * Keep the first copy of each comparable report. Rewrite an affected compiler
     * summary when its count agrees with the stream's error reports.
     *
     * @evidence contracts/common.md#principled-implementation A unique structured and rendered pair must agree on their header. Suppression requires an earlier pair with the same complete observable details. A summary changes only when its original total matches the observed stream.
     * @evidence contracts/common.md#clear-and-simple-design The comparison shares one key builder for typed and rendered headers. Stream reconstruction uses the same suppression decision as structured filtering.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Only eligible TypeScript source diagnostics enter the index. Missing or ambiguous pairs, incomplete related reports and indented compact output are preserved, and status passes through.
     * @evidence contracts/common.md#meaningful-documentation The method states which copy is retained and when a summary is rewritten. The enclosing class specifies the producer directory argument and cycle lifetime.
     * @evidence contracts/portability.md#os-neutral-implementation Native path resolution interprets project-relative names before the shared identity lookup. Rendered lines keep their original separators, and a rewritten summary uses its own line ending.
     * @evidence contracts/performance.md#efficient-algorithms A per-project header map and cycle set avoid pairwise checks. Candidate projects scan both streams and reconstruct only changed streams. Work includes path observations, parsing, text and key bytes.
     * @evidence contracts/performance.md#reuse-equivalent-work Prior reports and their cached path identities are reused for comparisons for this check cycle. An unchanged result is returned without reconstructing its streams or diagnostics.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The report index and stream arrays are local to the result. Cycle-wide keys and path observations remain reachable from their collector until the workspace checks complete.
     */
    keepNew(result: TtscBuildResult, cwd: string): TtscBuildResult;
}
