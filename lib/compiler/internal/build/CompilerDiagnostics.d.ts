import type { ITtscCompilerDiagnostic } from "../../../structures/ITtscCompilerDiagnostic";
import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
/**
 * Reading and comparing the compiler diagnostics a build printed.
 *
 * Ttsc receives diagnostics as rendered text from two producers, TypeScript-Go
 * and native plugin hosts, and has to turn that text into structured
 * {@link ITtscCompilerDiagnostic} values and decide when two reports are the
 * same problem. The comparison is what lets a failed plugin run fall back to a
 * plain type-check without printing each TypeScript error twice.
 *
 * @evidence contracts/common.md#principled-implementation Rendered-format parsing and typed diagnostic identity are grouped without conflating report suppression with successful build status.
 * @evidence contracts/common.md#clear-and-simple-design Public parsing, terminal-text cleaning and fallback selection share private normalizers/indexing rather than duplicating compiler report semantics across build lanes.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The API compares actual producer reports and preserves plugin codes instead of treating selected error strings as authoritative expected answers.
 * @evidence contracts/common.md#meaningful-documentation Namespace prose explains both producer formats and the failed-plugin fallback purpose; selected functions state coordinates, identity rules and null outcomes.
 *
 * @evidenceExclude contracts/portability.md#os-neutral-implementation This namespace grouping owns no native operation; selected parsing and filtering functions acknowledge their filename boundary separately.
 * @evidenceExclude contracts/performance.md#efficient-algorithms Processing choices belong to the selected parser/filter functions, not this namespace representation.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The grouping retains no diagnostic index across invocations; each selection operation owns its applicable reuse.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources No resource or historical diagnostic store is acquired by the namespace.
 */
export declare namespace CompilerDiagnostics {
    /**
     * Return fallback diagnostics the failed plugin did not already report.
     * Matching offsets take precedence only when both reports carry offsets;
     * otherwise rendered line and column determine the position. A completely
     * redundant fallback returns null. Partial filtering retains selected report
     * context, drops summary lines, and rejoins text with LF separators; text
     * before the first recognized report and nonindented context also survives.
     *
     * @evidence contracts/common.md#principled-implementation Identity includes category, typed code, file and headline; separate offset and rendered-position indexes preserve the pairwise rule when an offset is missing.
     * @evidence contracts/common.md#clear-and-simple-design Structured selection precedes rendered-text filtering, keeping diagnostic identity in one index helper and continuation handling in one text helper.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Fallback suppression compares actual reports and preserves surviving output; it does not recognize fixed error codes or suppress a failing status to satisfy an example.
     * @evidence contracts/common.md#meaningful-documentation The native comment explains position precedence, the null result and text-context preservation with prose separated from tags.
     * @evidence contracts/portability.md#os-neutral-implementation Rendered relative filenames are resolved by node:path against the compiler cwd; report filenames otherwise retain the producer's native spelling without guessed case folding.
     * @evidence contracts/performance.md#efficient-algorithms Separate identity/offset/position indexes avoid failure-by-fallback and selected-by-line cross products. Building and querying keys includes headline scans, JSON tuple serialization and hashing of diagnostic text; partial stdout/stderr filtering performs ANSI removal, format regex matching and native path normalization per line. Work and temporary records depend on diagnostic, line and text sizes; regex backtracking is not bounded by index cardinality.
     * @evidence contracts/performance.md#reuse-equivalent-work The selected diagnostic index is shared by stdout and stderr filtering, since both outputs refer to the same surviving population.
     *
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Diagnostic indexes and output arrays are invocation-local; this function owns no persistent cache or handle.
     */
    function filterReportedTypeScriptDiagnostics(failure: TtscBuildResult, typechecked: TtscBuildResult, cwd: string): TtscBuildResult | null;
    /**
     * Try to parse a single line as a TypeScript compiler diagnostic in one of
     * three formats:
     *
     * - `file:line:col - category TSxxxx: message` (colon-separated, tsgo style)
     * - `file(line,col): category TSxxxx: message` (paren style, classic tsc)
     * - `category TSxxxx: message` (global, no file)
     *
     * Codes may also be bare digits or plugin-defined tokens. Line and column
     * retain the producer's one-based coordinates. Relative filenames remain
     * relative when cwd is absent. Returns null for an unrecognized line.
     *
     * @evidence contracts/common.md#principled-implementation Anchored format recognizers distinguish file and global reports; only TS-prefixed or bare numeric codes become numbers, preserving plugin-code identity.
     * @evidence contracts/common.md#clear-and-simple-design Three explicit render formats feed the same category, code and filename normalizers; unrecognized text is left for the caller's continuation handling.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Patterns implement compiler and plugin render formats instead of matching selected messages or coercing arbitrary plugin prefixes into TypeScript numbers.
     * @evidence contracts/common.md#meaningful-documentation Native documentation gives accepted forms, coordinate units, optional cwd meaning and the null outcome in separated paragraphs.
     * @evidence contracts/portability.md#os-neutral-implementation Native node:path recognizes absolute paths and resolves relative paths against cwd; greedy filename captures retain drive colons without treating protocol spelling as filesystem identity.
     * @evidence contracts/performance.md#efficient-algorithms At most three anchored format matches precede category/code conversion and native filename normalization. Captures, numeric token conversion and path text contribute processing/storage cost; the greedy/optional filename patterns can backtrack on malformed lines, so three recognizers do not establish a linear-time ceiling.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This parser coordinates no repeated producer or cross-request computation; diagnostic indexing belongs to the selecting operation.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources A parsed record is returned immediately; the parser retains no history or native resource.
     */
    function parseDiagnosticLine(line: string, cwd: string | undefined): ITtscCompilerDiagnostic | null;
    /**
     * Render structured diagnostics as plain TypeScript diagnostic lines so
     * text-oriented callers (`ttsc`, `ttsx`, `prepareExecution`) display findings
     * from structured-only producers such as in-memory snapshot builds.
     *
     * Each line uses the classic `file(line,character): category TScode: message`
     * shape when a file and line are present, `file: category TScode: message`
     * when only a file is present, and `category TScode: message` for global
     * diagnostics. Numeric codes carry the `TS` prefix; string plugin codes stay
     * verbatim.
     *
     * @param diagnostics Structured diagnostics to render.
     * @returns Newline-joined diagnostic text, or an empty string when none
     *   exist.
     * @evidence contracts/common.md#principled-implementation Every structured field (file, one-based line/character, category, numeric TS or string plugin code, and messageText) maps directly to the compiler's own diagnostic line grammar without dropping or rewriting codes.
     * @evidence contracts/common.md#clear-and-simple-design One pure formatter serves snapshot builds and single-root failure reporting, avoiding duplicated inline formatters across launchers.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing locations remain omitted rather than fabricated, and non-numeric plugin codes stay verbatim instead of being coerced.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs document all three location shapes and numeric vs string code formatting.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Formatting already-resolved diagnostic strings touches no native filesystem or process boundary.
     * @evidence contracts/performance.md#efficient-algorithms One linear map and join over the diagnostic array, proportional to diagnostic count and message text bytes.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Pure text formatting coordinates no shared computation across calls.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned string transfers to the caller without retaining diagnostic references or handles.
     */
    function formatDiagnostics(diagnostics: readonly ITtscCompilerDiagnostic[]): string;
    /**
     * Strip ANSI escape sequences from `text` for line-by-line diagnostic
     * parsing.
     *
     * @evidence contracts/common.md#principled-implementation The CSI pattern removes terminal control sequences while retaining diagnostic text for format parsing.
     * @evidence contracts/common.md#clear-and-simple-design One text transformation serves both structured parsing and selected-output filtering without coupling either caller's state.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts This strips recognized control syntax, not error messages or producer-specific expected outputs.
     * @evidence contracts/common.md#meaningful-documentation The native comment states the parsing purpose and supported escape family; descriptive prose precedes the acknowledgment block.
     *
     * @evidenceExclude contracts/portability.md#os-neutral-implementation This function transforms terminal text without accessing native paths, filesystem capabilities or processes.
     *
     * @evidence contracts/performance.md#efficient-algorithms One global scan constructs the stripped text in space proportional to the input; no per-character array or repeated prefix concatenation is used.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Stripping one supplied string does not coordinate a shared producer or retained cross-request result.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The string transformation owns no retained cache or handle.
     */
    function stripAnsi(text: string): string;
}
