/**
 * Parse the text of a JSONC configuration file, a `tsconfig.json` or a
 * `jsconfig.json`, by the grammar TypeScript-Go reads one with.
 *
 * This parser models the compiler's config literal grammar: comments that end
 * at any ECMAScript line terminator (`\n`, `\r`, U+2028, U+2029), every
 * character it counts as whitespace (a byte-order mark, a no-break space, the
 * Unicode space separators), trailing commas, hexadecimal, octal, binary,
 * fractional and separated numbers, valid string escapes, and a file holding no
 * value at all, which reads as an empty object. It rejects: a key or string
 * that is not double-quoted (TS1327), a value that is not a literal (TS1328), a
 * legacy octal number (TS1121), a missing comma, and text after the root value.
 * Legacy octal and decimal string escapes and malformed hexadecimal or Unicode
 * escapes are rejected because the compiler scanner reports them, even when it
 * constructs a recovery string. Raw U+2028/U+2029 remain string data; escaped
 * line terminators continue the string. Returned objects preserve their
 * authored keys, including an empty key and `__proto__`; this is not a
 * reproduction of the compiler's recovery AST projection or diagnostic
 * messages. Comment stripping over `JSON.parse` would reject the supported
 * non-JSON literal forms.
 *
 * The one reading of that grammar in the workspace. ttsc's own project reader
 * reads every config through it (`readJsoncFile`), and `@ttsc/unplugin` reads
 * the configs it builds its membership policy and alias overlay from through
 * the `ttsc/tsconfig` entry, so the two cannot disagree about what a config
 * says. A failure names the line and UTF-16 column of the original text,
 * treating CRLF as one line end and recognizing U+2028/U+2029 line ends.
 *
 * @param input The file's text as read.
 * @returns The parsed value.
 * @throws A `SyntaxError` naming the position of text that is not a config.
 * @evidence contracts/common.md#principled-implementation Recursive descent follows the compiler config's literal, trivia and comma grammar; explicit property definition preserves __proto__ as data, and JavaScript Number represents numeric values rather than preserving arbitrary-precision source spelling. Error positions count the original UTF-16 text and ECMAScript line terminators.
 * @evidence contracts/common.md#clear-and-simple-design One cursor owns token consumption and positioned failures, while bounded lexical helpers handle strings, numbers and trivia. Public parsing returns a fresh value; filesystem attribution and object-root validation remain reader responsibilities.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The parser implements the supported compiler grammar directly instead of stripping comments into a narrower JSON grammar or accepting particular config filenames and fixture values.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain accepted grammar, rejected forms, shared consumers and original-text positions, followed by native parameter/result/failure tags and separated acknowledgments following the documentation skill.
 * @evidence contracts/performance.md#efficient-algorithms The cursor advances through N text units; sticky token patterns avoid materializing the remaining suffix for every literal, and string spans are joined once rather than appended character by character. Parsing retains O(N) value storage and O(D) recursive frames for depth D; an error-position scan adds at most O(N). Native stack limits still bound supported nesting depth.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each call returns a fresh mutable object/array tree; sharing a previous parse would expose one caller's mutations to another. This pure parser owns no immutable-result cache or coordinated config lifecycle.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The reader and lexical span arrays are invocation-local, and the parsed value transfers to its caller; no historical config tree, descriptor or task is retained in the module.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation parseJsonc computes from its arguments only; it opens no file, builds no path and calls no platform or process API.
 */
export declare function parseJsonc(input: string): unknown;
