"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompilerTrackedFilesIndex = void 0;
const node_path_1 = __importDefault(require("node:path"));
const resolveFilesystemPath_1 = require("../../../internal/pathIdentity/resolveFilesystemPath");
/**
 * Caller-owned lexical pre-filter index over an immutable tracked-file map.
 *
 * `planCompilerDirectoryWatchEvent` and `WatchTopology` frequently check
 * whether an untracked path matches any tracked file, contains a tracked file,
 * or carries a tracked member's extension. On large Programs (18,000+ files),
 * linearly scanning `trackedFiles.values()` per event burns hundreds of
 * milliseconds of CPU per untracked file event (#2113).
 *
 * Every entry in `trackedFiles` is indexed once by its ASCII-folded resolved
 * path, its ASCII-folded ancestor directories, and its lower-case extension.
 * Paths containing any non-ASCII character are kept in `nonAscii` so callers
 * always verify them through the transaction's native lexical relation without
 * inventing Unicode case equivalence.
 *
 * @evidence contracts/common.md#principled-implementation ASCII-folded exact paths and ancestors are necessary conditions for ASCII lexical matching and containment; non-ASCII entries remain explicitly enumerated for full native verification.
 * @evidence contracts/common.md#clear-and-simple-design One namespace builds a single immutable index shared by event planning, own-write filtering and directory-extension checks.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Non-ASCII spellings are never folded or dropped; every ASCII hit is still verified by the caller's native lexical identity relation.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the problem on large Programs, the ASCII necessary condition and non-ASCII preservation.
 * @evidence contracts/portability.md#os-neutral-implementation `resolveFilesystemPath` and `node:path` apply host path normalization and ancestor traversal without assuming filesystem case sensitivity.
 * @evidence contracts/performance.md#efficient-algorithms Construction runs one linear pass over tracked files and distinct directories, enabling O(1) extension lookups and O(1) rejection of unrelated ASCII paths.
 * @evidence contracts/performance.md#reuse-equivalent-work Callers key one index to an immutable tracked-file map reference and reuse it across every watch event until membership changes.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The namespace retains no cache; returned index structures transfer to the caller and expire when replaced.
 */
var CompilerTrackedFilesIndex;
(function (CompilerTrackedFilesIndex) {
    /**
     * Whether `value` consists solely of ASCII code points (`0x00..0x7F`).
     *
     * @evidence contracts/common.md#principled-implementation Matches the exact ASCII range folded by `createFilesystemPathIdentityContext` so non-ASCII strings take the unnarrowed native path.
     * @evidence contracts/common.md#clear-and-simple-design One shared predicate prevents callers from drifting on the ASCII boundary.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No Unicode case folding is assumed outside ASCII.
     * @evidence contracts/common.md#meaningful-documentation States the exact code-point range.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Pure code-point test with no native boundary.
     * @evidence contracts/performance.md#efficient-algorithms Single linear scan over string characters.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Pure predicate on one string.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Retains nothing.
     */
    function isAscii(value) {
        for (let index = 0; index < value.length; index++) {
            if (value.charCodeAt(index) > 0x7f)
                return false;
        }
        return true;
    }
    CompilerTrackedFilesIndex.isAscii = isAscii;
    /**
     * Build an immutable lexical pre-filter index for `trackedFiles`.
     *
     * @evidence contracts/common.md#principled-implementation Indexes every value in `trackedFiles`, separating ASCII paths from non-ASCII paths and recording every ancestor directory of ASCII members.
     * @evidence contracts/common.md#clear-and-simple-design One pass populates exact-path, ancestor, non-ASCII and extension indexes.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No tracked file is omitted; non-ASCII spellings are preserved verbatim in `nonAscii`.
     * @evidence contracts/common.md#meaningful-documentation States the indexed population.
     * @evidence contracts/portability.md#os-neutral-implementation Uses `resolveFilesystemPath` and the supplied platform's `node:path` grammar (`path.win32` or `path.posix`) for path normalization, extension extraction and parent traversal.
     * @evidence contracts/performance.md#efficient-algorithms Visits each file once and stops each ancestor walk at the first already-indexed directory, costing O(F + D) rather than O(F * depth).
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Callers reuse the returned index across events while their tracked-file map stays unchanged.
     * @evidence contracts/performance.md#bound-retention-and-release-resources All structures transfer to the caller; nothing is retained in module state.
     */
    function create(trackedFiles, platform = process.platform) {
        const pathApi = platform === "win32" ? node_path_1.default.win32 : node_path_1.default.posix;
        const ancestorLowers = new Set();
        const byLower = new Map();
        const extensions = new Set();
        const nonAscii = [];
        for (const file of trackedFiles.values()) {
            const ext = pathApi.extname(file).toLowerCase();
            if (ext !== "")
                extensions.add(ext);
            const resolved = (0, resolveFilesystemPath_1.resolveFilesystemPath)(file, platform);
            if (!isAscii(resolved)) {
                nonAscii.push(file);
                continue;
            }
            const lower = resolved.toLowerCase();
            const bucket = byLower.get(lower);
            if (bucket === undefined)
                byLower.set(lower, [file]);
            else
                bucket.push(file);
            let current = lower;
            while (!ancestorLowers.has(current)) {
                ancestorLowers.add(current);
                const parent = pathApi.dirname(current);
                if (parent === current)
                    break;
                current = parent;
            }
        }
        return { ancestorLowers, byLower, extensions, nonAscii, platform };
    }
    CompilerTrackedFilesIndex.create = create;
})(CompilerTrackedFilesIndex || (exports.CompilerTrackedFilesIndex = CompilerTrackedFilesIndex = {}));
//# sourceMappingURL=CompilerTrackedFilesIndex.js.map