"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompilerArgumentsInspection = void 0;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const readCompilerOptionOccurrence_1 = require("../../flags/readCompilerOptionOccurrence");
/**
 * Inspect compiler argument frames without replacing the emitting producer.
 * Response identity and content are observed; native occurrence widths keep
 * dash and @ operands with their options. Unknown or incomplete inspection
 * requests fail before a reporting flag can become a missing scalar value.
 *
 * @evidence contracts/common.md#principled-implementation Shared native occurrence widths preserve option operands and response-frame boundaries; bracketed physical metadata and hashes establish observations without inventing compiler ownership.
 * @evidence contracts/common.md#clear-and-simple-design The namespace owns argument inspection and its file observation representation; callers retain executable selection, native validation and emission.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Existing native response tokenization and metadata are retained, with generated occurrence consumption rather than independent option arity guesses or foreign method replacement.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains refusal, observation limits and producer ownership; members document transferred response observations and physical file signatures.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The grouping owns no independent native representation; its inspection and observation members describe their filesystem boundaries.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The grouping has no independent computation; the selected members own scans and hashing.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work No namespace cache or shared task is retained.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Invocation-local inspection and synchronous file operations have member owners.
 */
var CompilerArgumentsInspection;
(function (CompilerArgumentsInspection) {
    /**
     * Expand observed response frames while preserving native operand positions.
     * Throws when read-only reporting cannot safely extend the original frame.
     * The producer still receives the caller's original argv and owns
     * diagnostics. Response text is read separately between two hashed
     * observations; equality does not establish an atomic snapshot or detect a
     * change restored in between.
     *
     * @evidence contracts/common.md#principled-implementation A stack preserves each response frame and occurrence widths skip scalar operands; bare booleans receive an explicit value only in the inspection projection so parent tokens cannot bind across frames.
     * @evidence contracts/common.md#clear-and-simple-design One cursor per frame and one active physical-path set distinguish ordered reuse from cycles, returning projected argv and the observations needed by the emission owner.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts This is conservative inspection admission, not a second native option validator; unknown or unsafe frames throw without rewriting the actual producer request.
     * @evidence contracts/common.md#meaningful-documentation The comment describes projected argv, refusal and retained native diagnostic ownership.
     * @evidence contracts/portability.md#os-neutral-implementation Native real paths and bigint file metadata identify response files; UTF-8 and BOM-selected UTF-16 decoding preserve the existing native filesystem text boundary.
     * @evidence contracts/performance.md#efficient-algorithms Cursors advance through expanded occurrences; each response expansion performs two hashed file observations and a separate decoded read, plus native path resolution and tokenization. Cost follows all reread bytes, expanded argument text and path/metadata work; repeated frames and expansion depth have no fixed cap.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Response files are reread for each invocation because bytes and identity may change; no earlier request establishes continued validity.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Synchronous reads retain no handles; active paths leave the set as frames close, and projected arguments and observations transfer to the caller. Stack, decoded buffers and output follow the uncapped expanded invocation; failures leave only call-local state for collection.
     */
    function inspect(args, cwd) {
        const observations = new Map();
        const projected = [];
        const active = new Set();
        const frames = [{ args, index: 0 }];
        while (frames.length !== 0) {
            const frame = frames[frames.length - 1];
            if (frame.index === frame.args.length) {
                if (frame.physical !== undefined)
                    active.delete(frame.physical);
                frames.pop();
                continue;
            }
            const index = frame.index;
            const token = frame.args[index];
            if (token.startsWith("@")) {
                frame.index++;
                const file = node_path_1.default.resolve(cwd, token.slice(1));
                const before = observeInputFile(file);
                const physical = JSON.parse(before)[0];
                if (active.has(physical))
                    throw new Error(`Cyclic compiler response file: ${file}`);
                const text = responseText(node_fs_1.default.readFileSync(file));
                if (observeInputFile(file) !== before)
                    throw new Error(`Compiler response file changed during reading: ${file}`);
                const previous = observations.get(file);
                if (previous !== undefined && previous !== before)
                    throw new Error(`Compiler response file changed between reads: ${file}`);
                observations.set(file, before);
                active.add(physical);
                frames.push({ args: responseTokens(text), index: 0, physical });
                continue;
            }
            const occurrence = (0, readCompilerOptionOccurrence_1.readCompilerOptionOccurrence)(frame.args, index);
            if (token.startsWith("-")) {
                const option = occurrence.option;
                if (option === undefined ||
                    token.includes("=") ||
                    (option.kind !== "boolean" &&
                        option.kind !== "list" &&
                        occurrence.width === 1) ||
                    (option.kind === "boolean" && occurrence.booleanValue === undefined))
                    throw new Error(`Unsupported or incomplete compiler inspection option: ${token}`);
            }
            projected.push(...frame.args.slice(index, index + occurrence.width));
            if (occurrence.option?.kind === "boolean" && occurrence.width === 1)
                projected.push(occurrence.booleanValue === true ? "true" : "false");
            frame.index += occurrence.width;
        }
        return { args: projected, observations };
    }
    CompilerArgumentsInspection.inspect = inspect;
    /**
     * Bracket a regular file read with physical identity and bigint metadata.
     * Executable cross-command observations omit ctime; source observations keep
     * it. A change restored between observations can remain invisible.
     *
     * @evidence contracts/common.md#principled-implementation Real paths, object metadata and SHA256 bytes describe the actual observed file; before/after equality rejects an unstable read, with executable ctime omitted only from the returned cross-command signature.
     * @evidence contracts/common.md#clear-and-simple-design One serialized signature is shared by source, executable and response observation consumers.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No path spelling, same-stem output or version label substitutes for observed physical identity and bytes; the documented gap is not claimed atomic.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains metadata bracketing, executable ctime and the observation gap.
     * @evidence contracts/portability.md#os-neutral-implementation Native realpath and bigint stat values represent physical objects without assuming platform case policy or inode precision in JavaScript numbers.
     * @evidence contracts/performance.md#efficient-algorithms One file read and SHA256 hash scan the file bytes; two native realpath resolutions and two bigint stats also contribute filesystem cost. Signature construction, comparisons and JSON serialization follow path and metadata text, with a transient file-sized buffer and returned signature.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A current observation cannot reuse earlier bytes without validating the same current identity and contents; no history is cached here.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Synchronous readFile and stat operations retain no open handle; the signature transfers to its caller.
     */
    function observeInputFile(source, kind = "source") {
        const physical = node_fs_1.default.realpathSync.native(source);
        const before = node_fs_1.default.statSync(source, { bigint: true });
        if (!before.isFile())
            throw new Error("Observed compiler input is not a regular file.");
        const hash = (0, node_crypto_1.createHash)("sha256")
            .update(node_fs_1.default.readFileSync(source))
            .digest("hex");
        const after = node_fs_1.default.statSync(source, { bigint: true });
        const fullSignature = (stat) => [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(":");
        if (fullSignature(before) !== fullSignature(after) ||
            node_fs_1.default.realpathSync.native(source) !== physical)
            throw new Error("Compiler input changed during observation.");
        const signature = kind === "source"
            ? fullSignature(after)
            : [after.dev, after.ino, after.size, after.mtimeNs].join(":");
        return JSON.stringify([physical, signature, hash]);
    }
    CompilerArgumentsInspection.observeInputFile = observeInputFile;
})(CompilerArgumentsInspection || (exports.CompilerArgumentsInspection = CompilerArgumentsInspection = {}));
/** Native filesystem decoding strips UTF-8/UTF-16 BOMs before tokenization. */
function responseText(bytes) {
    if (bytes.length >= 2) {
        const littleEndian = bytes[0] === 0xff && bytes[1] === 0xfe;
        const bigEndian = bytes[0] === 0xfe && bytes[1] === 0xff;
        if (littleEndian || bigEndian) {
            if (bytes.length % 2 !== 0)
                throw new Error("Incomplete UTF-16 compiler response text.");
            return new node_util_1.TextDecoder(littleEndian ? "utf-16le" : "utf-16be", {
                ignoreBOM: true,
            }).decode(bytes.subarray(2));
        }
    }
    const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
    return bytes.subarray(start).toString("utf8");
}
/** Native response grammar: ASCII control/space separators and whole quotes. */
function responseTokens(text) {
    const args = [];
    let position = 0;
    while (position < text.length) {
        while (position < text.length && text.charCodeAt(position) <= 32)
            position++;
        if (position === text.length)
            break;
        if (text[position] === '"') {
            const end = text.indexOf('"', position + 1);
            if (end === -1)
                throw new Error("Unterminated compiler response quote.");
            args.push(text.slice(position + 1, end));
            position = end + 1;
        }
        else {
            const start = position;
            while (position < text.length && text.charCodeAt(position) > 32)
                position++;
            args.push(text.slice(start, position));
        }
    }
    return args;
}
//# sourceMappingURL=CompilerArgumentsInspection.js.map