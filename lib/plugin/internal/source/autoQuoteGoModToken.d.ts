/**
 * Format a `go.mod`/`go.work` token using modfile's ASCII delimiter/comment
 * rules and Go double-quoted escape spellings. Clean tokens remain unchanged.
 * Printable categories come from the JavaScript runtime's Unicode tables,
 * rather than the selected Go toolchain's tables, so this is not a universal
 * byte-for-byte AutoQuote identity certificate across Unicode versions.
 *
 * Go token decoding requires Unicode scalar values. Malformed UTF-16 is not
 * validated here: a lone surrogate becomes a surrogate escape that Go rejects,
 * rather than a guaranteed lexer round-trip. Workspace consumers supply native
 * path strings; this formatter neither validates their existence nor repairs
 * malformed Unicode.
 *
 * @evidence contracts/common.md#principled-implementation The helpers use modfile ASCII delimiter/comment rules, runtime printable Unicode categories and Go escape spellings; the ASCII-delimiter branch tests whether that delimiter is the sole code unit. Unicode-table identity and malformed-UTF16 decoding are not certified.
 * @evidence contracts/common.md#clear-and-simple-design Quote selection, quoted emission and rune escaping remain separate private helpers under one token formatter.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Go grammar punctuation and control escapes are contract constants rather than consumer-specific path exceptions.
 * @evidence contracts/common.md#meaningful-documentation Owning prose explains clean-token preservation, comment/whitespace quoting, runtime Unicode-table dependence and the malformed-UTF16 limit; helper comments distinguish Go-style rules from universal cross-runtime identity.
 * @evidence contracts/performance.md#efficient-algorithms Selection and quoted emission each traverse at most the token's code points, using constant-time delimiter length checks rather than an additional full byte-length scan.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This formats one caller-provided token and does not coordinate a retained computation across requests.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The formatter retains no state or external resource after returning its string.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation autoQuoteGoModToken computes from its arguments only; it opens no file, builds no path and calls no platform or process API.
 */
export declare function autoQuoteGoModToken(token: string): string;
