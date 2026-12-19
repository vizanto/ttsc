"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validatePluginContributors = validatePluginContributors;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const resolvePluginSourcePath_1 = require("./resolvePluginSourcePath");
/**
 * Validate contributor records before native host compilation.
 *
 * The source preflight requires an immediate regular filename ending in .go but
 * not _test.go. It does not parse package syntax, build constraints or platform
 * suffixes; actual Go compilation owns buildability.
 *
 * @evidence contracts/common.md#principled-implementation Ordered checks establish unique names and absolute sources. Lossless physical qualification precedes directory admission and a regular non-test Go filename check. These checks do not certify Go buildability or freeze filesystem identity.
 * @evidence contracts/common.md#clear-and-simple-design One traversal owns contributor admission; a private directory predicate isolates regular non-test filename discovery.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The actual loader now calls this unchanged guard; unit callers do not replace contributor compilation or transport assertions.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes filename preflight from actual buildability. A physical source must have a lossless string path.
 *
 * @evidence contracts/portability.md#os-neutral-implementation Native absolute-path validation, stat and listing operate on the source qualified by the shared lossless physical resolver.
 * @evidence contracts/performance.md#efficient-algorithms Each contributor is checked with indexed seen-name membership and one direct directory listing, without recursive payload scans. Name regex/hash and path/entry text, native existence/stat/realpath operations and complete immediate-entry materialization contribute cost; record count alone does not bound that work.
 * @evidence contracts/performance.md#reuse-equivalent-work Within one request the seen-name set avoids repeated name searches; filesystem admission is reobserved because callers may mutate contributor source between requests.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Name sets and directory listings are invocation-local; returned ordered records transfer to the caller. Their bytes grow with accepted records and names/paths, while a listing materializes all immediate entries; no population ceiling or historical cache is owned here and synchronous filesystem APIs retain no open handle.
 */
function validatePluginContributors(plugin) {
    const contributors = plugin.contributors;
    if (contributors === undefined)
        return undefined;
    if (!Array.isArray(contributors)) {
        throw new Error(`ttsc: plugin "${plugin.name}" "contributors" must be an array of { name, source } entries`);
    }
    if (contributors.length === 0)
        return undefined;
    const seen = new Set();
    const out = [];
    for (const [index, entry] of contributors.entries()) {
        if (typeof entry !== "object" || entry === null) {
            throw new Error(`ttsc: plugin "${plugin.name}" contributors[${index}] must be an object`);
        }
        const { name, source } = entry;
        if (typeof name !== "string" || !CONTRIBUTOR_NAME_PATTERN.test(name)) {
            throw new Error(`ttsc: plugin "${plugin.name}" contributors[${index}].name must match /^[a-z][a-z0-9_]*$/; ` +
                `got ${JSON.stringify(name)}`);
        }
        if (seen.has(name)) {
            throw new Error(`ttsc: plugin "${plugin.name}" contributors[${index}] duplicate name ${JSON.stringify(name)}`);
        }
        seen.add(name);
        if (typeof source !== "string" || source.length === 0) {
            throw new Error(`ttsc: plugin "${plugin.name}" contributors[${index}].source must be a non-empty string`);
        }
        if (!node_path_1.default.isAbsolute(source)) {
            throw new Error(`ttsc: plugin "${plugin.name}" contributors[${index}].source must be an absolute path; ` +
                `got ${JSON.stringify(source)}`);
        }
        const physical = (0, resolvePluginSourcePath_1.resolvePluginSourcePath)(source, "contributor source");
        if (!node_fs_1.default.existsSync(physical) || !node_fs_1.default.statSync(physical).isDirectory()) {
            throw new Error(`ttsc: plugin "${plugin.name}" contributors[${index}].source must be an existing directory: ${source}`);
        }
        // Reject a directory lacking a regular non-test Go filename before
        // native host compilation can attribute a failure to scratch paths.
        // Filename admission does not certify package syntax or build constraints.
        if (!hasBuildableGoSource(physical)) {
            throw new Error(`ttsc: plugin "${plugin.name}" contributors[${index}].source must contain at least one non-test ".go" file: ${source}`);
        }
        out.push({ name, source: physical });
    }
    return out;
}
const CONTRIBUTOR_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;
function hasBuildableGoSource(dir) {
    // This immediate filename preflight is narrower than actual Go admission.
    // Ignored filename prefixes, build constraints and syntax remain compiler-owned.
    let entries;
    try {
        entries = node_fs_1.default.readdirSync(dir, { withFileTypes: true });
    }
    catch {
        return false;
    }
    return entries.some((entry) => entry.isFile() &&
        entry.name.endsWith(".go") &&
        !entry.name.endsWith("_test.go"));
}
//# sourceMappingURL=validatePluginContributors.js.map