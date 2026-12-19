import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
/**
 * Merge two `TtscBuildResult` values into one.
 *
 * - `status`: the right status wins unless it is 0 (failure propagates).
 * - `diagnostics`: concatenated left then right. When both reports use the
 *   supplied diagnostic directory, repeated complete TypeScript reports appear
 *   once in the structured diagnostics and streams.
 * - `emittedFiles`: right wins when present, otherwise left is kept.
 * - `emittedSources`: only the right phase's proof survives. An unknown later
 *   producer must not inherit an earlier phase's source ownership.
 * - `stdout`/`stderr`: concatenated left then right.
 * - Check inputs are unioned; independently compatible content and physical
 *   witnesses survive. A lost witness cannot be restored by a later phase.
 *   Explicit observation incompleteness is sticky.
 * - `environmentInputs`: unioned; two phases that recorded different values for
 *   one name withdraw reuse through `observationsComplete: false`.
 * - `programFiles`: the right phase's report wins, otherwise the left's.
 *
 * Only the right phase's complete Program-report acknowledgement survives; an
 * earlier check cannot certify a later transform host's diagnostics.
 *
 * The shared normalizer moves combined stdout to stderr when the merged result
 * failed and stderr is blank, preserving visibility for stderr-only consumers.
 *
 * @evidence contracts/common.md#principled-implementation Ordered concatenation preserves independent reports and failures. A common diagnostic directory enables comparison of complete TypeScript reports. Only the right phase's emitted-source proof and completion fact survive. Check declarations and explicit incompleteness accumulate, while each content/physical witness must agree across every declaring phase and a lost witness cannot be restored later.
 * @evidence contracts/common.md#clear-and-simple-design Field selection is explicit in one result literal. A shared collector compares duplicate reports, the shared host input merger applies the same rule to content and physical identity, and the shared normalizer owns output visibility.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Status and emitted-file selection follow phase-result semantics without special cases for particular plugins or errors.
 * @evidence contracts/common.md#meaningful-documentation The native list describes each field's precedence, including why provenance differs from emitted-file listing; prose and tags are separated.
 * @evidence contracts/performance.md#efficient-algorithms Without diagnostic candidates in both phases the arrays and text are concatenated directly. Otherwise one temporary collector indexes the reports and resolves file identities before concatenation. Each declared input list is indexed once for both witness kinds in linear time; supplied diagnostics prevent the normalizer from reparsing them.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Combining two supplied results does not coordinate shared production or cross-request work.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned result transfers combined data to the caller and no history or handle is retained.
 * @evidence contracts/portability.md#os-neutral-implementation The caller supplies the common diagnostic directory. The shared report collector owns native file identity, while check input witness spellings and values are compared literally as producer-reported data.
 */
export declare function appendBuildOutput(left: TtscBuildResult, right: TtscBuildResult, diagnosticCwd?: string): TtscBuildResult;
/**
 * Preserve each phase's source closure and refuse contradictory witnesses.
 *
 * @evidence contracts/common.md#principled-implementation Own dictionary entries union every producer's source authority without admitting inherited properties; conflicting content, physical and predicate observations leave an explicit proof failure instead of selecting a later witness. A private null-prototype failure accumulator preserves reserved keys and projects to the established ordinary public object.
 * @evidence contracts/common.md#clear-and-simple-design One graph combiner serves check composition and the later transform phase without reading inputs or creating a Program.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Reported omissions remain omissions; incompatible witnesses cannot be replaced by current filesystem observations.
 * @evidence contracts/common.md#meaningful-documentation The native description states phase composition and the unresolved-witness behavior without claiming execution acceptance.
 * @evidence contracts/performance.md#efficient-algorithms Each graph map and list is visited to union memberships and compare overlapping witnesses. Set membership avoids list cross-products; JSON comparison still visits overlapping predicate/value bytes and allocates comparison strings. Temporary maps, lists and Sets follow both graph populations, without a size ceiling here.
 * @evidence contracts/performance.md#reuse-equivalent-work The combiner preserves supplied generation authority and compares overlapping witnesses; it retains no prior merged verdict and performs no input observation. A merged graph does not authorize reuse until the consuming generation validates every preserved witness and failure.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Union maps, arrays, Sets and comparison strings are call-owned and the returned graph transfers to its caller. Inputs remain borrowed, and no historical graph population, native handle or background task is retained here; payload size is not capped.
 * @evidence contracts/portability.md#os-neutral-implementation Compiler-reported graph coordinates and physical witnesses pass through unchanged. Case policy is retained only when both reports agree, and incompatible explicit policies leave proof failures; this combiner performs no native path lookup, separator rewriting or OS-name inference.
 */
export declare function mergeCheckGraphs(left: TtscBuildResult["graph"], right: TtscBuildResult["graph"]): TtscBuildResult["graph"];
