"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseNativeTransformOutput = parseNativeTransformOutput;
exports.parseReferenceGraph = parseReferenceGraph;
exports.parseGraphInputObservations = parseGraphInputObservations;
const node_path_1 = __importDefault(require("node:path"));
const parseEnvironmentInputs_1 = require("./parseEnvironmentInputs");
/**
 * Parse the JSON envelope written by the native transform host to stdout.
 *
 * The `typescript` field must be a `Record<string, string>`. Any other shape is
 * treated as a protocol error with a specific source-shape message. JSON parse
 * errors instead report the captured stderr, or stdout when stderr is empty.
 *
 * The optional `dependencies`, `dependenciesComplete`, `graph`, `sourceMaps`,
 * and `volatile` fields (see `ITtscCompilerTransformation`) are forwarded when
 * well-formed; entries that do not match the expected shape are dropped rather
 * than failing the transform. The fields are advisory invalidation metadata,
 * not output.
 *
 * Source-keyed records retain literal keys, including names inherited by
 * ordinary JavaScript objects, as enumerable own data properties.
 *
 * Dropping a malformed `dependenciesComplete` member is the safe direction on
 * purpose: an unlisted file keeps the sound host-owned bound, so a garbled
 * declaration costs over-invalidation, never a stale output.
 *
 * Observation limits have a stricter protocol: completeness is only explicit
 * false, and per-input reasons require absolute native paths and the supported
 * unavailable reason. Invalid limit metadata fails instead of becoming an
 * exemption; omission asserts no completeness. Recorded environment reads are
 * strict too: dropping a malformed entry would hide an input, so a malformed
 * `environmentInputs` section fails the response.
 *
 * @evidence contracts/common.md#principled-implementation Required source output is decoded as an object of strings; advisory members are retained only by their declared shape with literal source keys stored as own data properties, while malformed observation exemptions fail rather than authorize reuse.
 * @evidence contracts/common.md#clear-and-simple-design This decoder owns the wire shape independently of process execution and proof revalidation; private helpers validate the distinct optional sections.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing or malformed source output is never synthesized; omission of optional metadata cannot create observation authority.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs distinguish source-shape errors from JSON error context and explain advisory filtering, literal source-key retention and stricter observation limits; returned fields distinguish source text from producer claims.
 * @evidence contracts/portability.md#os-neutral-implementation Host proof paths use native path.isAbsolute and path.resolve; graph keys retain compiler spellings. Decoding opens no file or process and applies no platform case folding.
 * @evidence contracts/performance.md#efficient-algorithms JSON decoding and bounded section scans take time and request space linear in envelope bytes, keys and list members; Object.keys emptiness checks add linear scans without changing that bound, and predicate consistency checks inspect fixed fields without rereading directory-list members.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each captured producer response is independently decoded; the function retains no result or validity proof for later requests.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Decoded records are request-owned and transfer to the caller; no response history, watcher or native handle survives in the decoder.
 */
function parseNativeTransformOutput(
/** Captured standard output containing the native JSON envelope. */
stdout, 
/** Captured standard error used when no JSON response can be decoded. */
stderr) {
    try {
        const parsed = JSON.parse(stdout);
        if (typeof parsed !== "object" ||
            parsed === null ||
            Array.isArray(parsed) ||
            !isTextRecord(parsed.typescript)) {
            throw new Error("ttsc: native transform host did not return a TypeScript source map");
        }
        if (parsed.observationsComplete !== undefined &&
            parsed.observationsComplete !== false) {
            throw new Error("ttsc: invalid native observation-completeness marker");
        }
        const hostInputProofFailures = parseObservationUnavailable(parsed.hostInputProofFailures);
        const dependencies = parseDependencyLists(parsed.dependencies);
        const dependenciesComplete = parseFileList(parsed.dependenciesComplete);
        const graph = parseReferenceGraph(parsed.graph);
        const environmentInputs = (0, parseEnvironmentInputs_1.parseEnvironmentInputs)(parsed.environmentInputs);
        const hostInputHashes = parseHostInputHashes(parsed.hostInputHashes);
        const hostInputRealpaths = parseHostInputRealpaths(parsed.hostInputRealpaths);
        const hostInputs = parseFileList(parsed.hostInputs);
        const sourceMaps = parseSourceMaps(parsed.sourceMaps, parsed.typescript);
        const volatile = parseFileList(parsed.volatile);
        return {
            ...(dependencies === undefined ? {} : { dependencies }),
            ...(dependenciesComplete === undefined ? {} : { dependenciesComplete }),
            ...(environmentInputs === undefined ? {} : { environmentInputs }),
            ...(graph === undefined ? {} : { graph }),
            ...(hostInputHashes === undefined ? {} : { hostInputHashes }),
            ...(hostInputRealpaths === undefined ? {} : { hostInputRealpaths }),
            ...(hostInputProofFailures === undefined
                ? {}
                : { hostInputProofFailures }),
            ...(parsed.observationsComplete === false
                ? { observationsComplete: false }
                : {}),
            ...(hostInputs === undefined ? {} : { hostInputs }),
            ...(sourceMaps === undefined ? {} : { sourceMaps }),
            ...(volatile === undefined ? {} : { volatile }),
            diagnostics: Array.isArray(parsed.diagnostics) ? parsed.diagnostics : [],
            typescript: parsed.typescript,
        };
    }
    catch (error) {
        if (error instanceof Error && !(error instanceof SyntaxError)) {
            throw error;
        }
        throw new Error((stderr || stdout).trim() ||
            "ttsc: native transform host returned no output");
    }
}
/**
 * Decode only explicit producer reports of unavailable host observation.
 * Absolute native input keys and the one supported reason are required;
 * malformed reports fail rather than weakening mutation admission.
 */
function parseObservationUnavailable(value) {
    if (value === undefined)
        return undefined;
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new Error("ttsc: invalid native host-observation failure record");
    }
    const output = Object.create(null);
    for (const [file, reason] of Object.entries(value)) {
        if (!node_path_1.default.isAbsolute(file) || reason !== "observation-unavailable") {
            throw new Error("ttsc: invalid native host-observation failure entry");
        }
        output[node_path_1.default.resolve(file)] = reason;
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/**
 * Parse the envelope's per-file source maps.
 *
 * An entry survives only when it is a version 3 map with string `mappings`,
 * string `sources` and `names`, and a `sourcesContent` of strings or nulls, for
 * a file the envelope also carries text for. Anything else is dropped: a map a
 * consumer cannot read is no better than none.
 */
function parseSourceMaps(value, typescript) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const isStrings = (list) => Array.isArray(list) && list.every((entry) => typeof entry === "string");
    const output = {};
    for (const [file, map] of Object.entries(value)) {
        if (!Object.prototype.hasOwnProperty.call(typescript, file) ||
            typeof map !== "object" ||
            map === null) {
            continue;
        }
        const candidate = map;
        if (candidate.version !== 3 ||
            typeof candidate.mappings !== "string" ||
            !isStrings(candidate.sources) ||
            !isStrings(candidate.names) ||
            (candidate.file !== undefined && typeof candidate.file !== "string") ||
            (candidate.sourceRoot !== undefined &&
                typeof candidate.sourceRoot !== "string") ||
            (candidate.sourcesContent !== undefined &&
                !(Array.isArray(candidate.sourcesContent) &&
                    candidate.sourcesContent.every((entry) => entry === null || typeof entry === "string")))) {
            continue;
        }
        storeRecordEntry(output, file, candidate);
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/** Parse native evaluation-time SHA-256/null host-input fingerprints. */
function parseHostInputHashes(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const output = {};
    for (const [file, hash] of Object.entries(value)) {
        if (!node_path_1.default.isAbsolute(file) ||
            (hash !== null &&
                (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)))) {
            continue;
        }
        output[node_path_1.default.resolve(file)] = hash;
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/** Parse native evaluation-time realpath/null host-input identities. */
function parseHostInputRealpaths(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const output = {};
    for (const [file, realpath] of Object.entries(value)) {
        if (!node_path_1.default.isAbsolute(file) ||
            (realpath !== null &&
                (typeof realpath !== "string" || !node_path_1.default.isAbsolute(realpath)))) {
            continue;
        }
        output[node_path_1.default.resolve(file)] =
            realpath === null ? null : node_path_1.default.resolve(realpath);
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/**
 * Normalize the optional `dependencies` envelope field into a record of string
 * arrays, or `undefined` when absent or carrying nothing usable.
 */
function parseDependencyLists(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const output = {};
    for (const [key, entries] of Object.entries(value)) {
        if (!Array.isArray(entries)) {
            continue;
        }
        const files = entries.filter((entry) => typeof entry === "string");
        if (files.length !== 0) {
            storeRecordEntry(output, key, files);
        }
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/**
 * Normalize graph adjacency while retaining every well-formed node key.
 *
 * A leaf is intentionally encoded as an empty target array. Its key still
 * declares graph membership and lets persistent hosts bind the compiler-time
 * input proof for that source. A node needs a non-empty source key and an array
 * value; invalid array members are filtered without erasing a valid node.
 */
function parseGraphEdges(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const output = {};
    for (const [key, entries] of Object.entries(value)) {
        if (key.length === 0 || !Array.isArray(entries)) {
            continue;
        }
        storeRecordEntry(output, key, entries.filter((entry) => typeof entry === "string"));
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/**
 * Normalize the optional `graph` envelope section with the same tolerance as
 * `dependencies`: non-object sections are dropped, empty source keys and edge
 * entries that are not arrays are dropped, and non-string list members are
 * filtered. Empty arrays remain as graph nodes because leaf membership binds
 * compiler input proof. A section carrying nothing usable collapses to
 * `undefined`.
 *
 * Optional resolver-input members are left off when empty. A consumer that
 * narrows on their declared optional types therefore sees the same shape from
 * the decoded envelope and the wire.
 *
 * @evidence contracts/common.md#principled-implementation Normalized adjacency preserves leaf membership while optional resolver, content, physical and predicate reports retain their distinct proof meanings. Malformed predicate reports carry explicit failures; decoding supplies observations rather than current-state or completeness authority.
 * @evidence contracts/common.md#clear-and-simple-design One graph decoder composes the existing list, map and predicate decoders and omits absent optional channels. Native capture and later generation validation remain separate owners.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No source read, new Program or guessed witness repairs unavailable data. Empty unusable sections remain absent, conflicting predicate observations remain failures, and the compiler case policy comes only from an actual boolean report.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state tolerant graph normalization, leaf retention and optional channel shapes, separating wire decoding from behavioral acceptance.
 * @evidence contracts/performance.md#efficient-algorithms Decoding enumerates the supplied graph maps and lists, copies accepted members and normalizes predicate records. Work includes their field/path/value bytes and delegated native-path text checks, with temporary entry arrays and output maps proportional to accepted and inspected populations; no payload ceiling is imposed here.
 * @evidence contracts/performance.md#reuse-equivalent-work Each call decodes its supplied wire record without retaining a previous answer. Recorded witnesses transfer unchanged in meaning to the generation consumer, which separately proves whether the actual inputs still match.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Temporary enumeration arrays and parsed maps are call-owned; the returned DTO transfers to its caller without a historical cache, descriptor or task. The input wire value remains caller-owned and no byte or member cap is added.
 * @evidence contracts/portability.md#os-neutral-implementation Logical graph keys retain compiler protocol spelling; delegated physical/predicate decoding uses native path validation, and reported case policy is preserved rather than inferred from the OS. Decoding performs no filesystem observation or fixture-specific path substitution.
 */
function parseReferenceGraph(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const section = value;
    const candidates = parseDependencyLists(section.candidates) ?? {};
    const edges = parseGraphEdges(section.edges) ?? {};
    const globals = parseFileList(section.globals) ?? [];
    const configs = parseFileList(section.configs) ?? [];
    const resolutionInputs = parseFileList(section.resolutionInputs) ?? [];
    if (section.contentMapperInputs !== undefined &&
        (!Array.isArray(section.contentMapperInputs) ||
            section.contentMapperInputs.some((input) => typeof input !== "string" || input.length === 0)))
        throw new Error("ttsc: invalid native content mapper inputs");
    const contentMapperInputs = parseFileList(section.contentMapperInputs) ?? [];
    let membership;
    if (section.membership !== undefined) {
        const value = section.membership;
        if (typeof value !== "object" ||
            value === null ||
            Array.isArray(value) ||
            !Array.isArray(value.inputExtensions) ||
            value.inputExtensions.length === 0 ||
            value.inputExtensions.some((item) => typeof item !== "string" ||
                item.length <= 1 ||
                !item.startsWith(".") ||
                item.includes("/") ||
                item.includes("\\")) ||
            ![value.outDir, value.declarationDir].every((item) => item === null || (typeof item === "string" && node_path_1.default.isAbsolute(item))))
            throw new Error("ttsc: invalid native compiler membership policy");
        membership = {
            inputExtensions: [...value.inputExtensions],
            outDir: value.outDir,
            declarationDir: value.declarationDir,
        };
    }
    const inputHashes = parseGraphInputHashes(section.inputHashes);
    const parsedInputObservations = parseGraphInputObservations(section.inputObservations);
    const reportedInputProofFailures = parseGraphInputProofFailures(section.inputProofFailures);
    const inputProofFailures = {
        ...reportedInputProofFailures,
        ...parsedInputObservations.failures,
    };
    const inputRealpaths = parseGraphInputRealpaths(section.inputRealpaths);
    if (Object.keys(candidates).length === 0 &&
        Object.keys(edges).length === 0 &&
        globals.length === 0 &&
        configs.length === 0 &&
        resolutionInputs.length === 0 &&
        contentMapperInputs.length === 0 &&
        membership === undefined) {
        return undefined;
    }
    return {
        ...(Object.keys(candidates).length === 0 ? {} : { candidates }),
        ...(typeof section.compilationSnapshot === "string" &&
            section.compilationSnapshot.length !== 0
            ? { compilationSnapshot: section.compilationSnapshot }
            : {}),
        configs,
        edges,
        globals,
        ...(resolutionInputs.length === 0 ? {} : { resolutionInputs }),
        ...(contentMapperInputs.length === 0 ? {} : { contentMapperInputs }),
        ...(membership === undefined ? {} : { membership }),
        ...(inputHashes === undefined ? {} : { inputHashes }),
        ...(parsedInputObservations.observations === undefined
            ? {}
            : { inputObservations: parsedInputObservations.observations }),
        ...(Object.keys(inputProofFailures).length === 0
            ? {}
            : { inputProofFailures }),
        ...(inputRealpaths === undefined ? {} : { inputRealpaths }),
        // The compiler's case policy, kept only as the boolean it reports.
        ...(typeof section.useCaseSensitiveFileNames === "boolean"
            ? { useCaseSensitiveFileNames: section.useCaseSensitiveFileNames }
            : {}),
    };
}
/**
 * Parse path-keyed predicate observations and retain malformed entries as
 * failures. The native compile envelope's complete observation population uses
 * the same predicate grammar as a graph's, so it is parsed here too.
 *
 * @evidence contracts/common.md#principled-implementation Each entry is admitted only when every member it carries has the predicate grammar; a malformed or self-contradictory entry is reported as a failure under its key instead of being dropped, so a consumer cannot mistake a partial population for a complete one.
 * @evidence contracts/common.md#clear-and-simple-design One parser serves the graph section and the complete population, which share one wire shape.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No member is defaulted or repaired; an empty key is skipped because it names no path.
 * @evidence contracts/common.md#meaningful-documentation The prose states both producers and the retained-failure rule.
 * @evidence contracts/portability.md#os-neutral-implementation Keys stay the producer's spellings; physical paths inside predicates must be absolute under the host's native grammar.
 * @evidence contracts/performance.md#efficient-algorithms One pass over E entries with constant work per predicate member.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Decoding supplied data coordinates no shared work.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned records belong to the caller; nothing is retained.
 */
function parseGraphInputObservations(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return {};
    }
    const failures = {};
    const observations = {};
    for (const [file, entry] of Object.entries(value)) {
        if (file.length === 0)
            continue;
        const parsed = parseGraphInputObservation(entry);
        if (parsed === "malformed" || parsed === "conflicting") {
            storeRecordEntry(failures, file, `${parsed}-observation`);
        }
        else {
            storeRecordEntry(observations, file, parsed);
        }
    }
    return {
        ...(Object.keys(failures).length === 0 ? {} : { failures }),
        ...(Object.keys(observations).length === 0 ? {} : { observations }),
    };
}
/** Parse one predicate observation without guessing around a malformed member. */
function parseGraphInputObservation(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return "malformed";
    }
    const entry = value;
    const observation = {};
    if (Object.prototype.hasOwnProperty.call(entry, "nativePredicates")) {
        if (!Array.isArray(entry.nativePredicates) ||
            entry.nativePredicates.length === 0)
            return "malformed";
        const native = [];
        const kinds = new Set();
        for (let index = 0; index < entry.nativePredicates.length; index++) {
            const value = entry.nativePredicates[index];
            if (typeof value !== "object" || value === null || Array.isArray(value))
                return "malformed";
            const predicate = value;
            if (predicate.version !== 1 ||
                !["file", "directory", "entry", "optional-file"].includes(predicate.kind) ||
                typeof predicate.digest !== "string" ||
                !/^[0-9a-f]{64}$/.test(predicate.digest) ||
                typeof predicate.identityStable !== "boolean" ||
                !["cache", "watch"].includes(predicate.scope) ||
                (predicate.realpath !== null &&
                    (typeof predicate.realpath !== "string" ||
                        !node_path_1.default.isAbsolute(predicate.realpath))) ||
                kinds.has(`${predicate.kind}:${predicate.scope}`))
                return "malformed";
            kinds.add(`${predicate.kind}:${predicate.scope}`);
            native.push({
                version: 1,
                kind: predicate.kind,
                digest: predicate.digest,
                identityStable: predicate.identityStable,
                realpath: predicate.realpath,
                scope: predicate.scope,
            });
        }
        observation.nativePredicates = native;
    }
    if (Object.prototype.hasOwnProperty.call(entry, "accessibleEntries")) {
        const accessible = entry.accessibleEntries;
        if (typeof accessible !== "object" ||
            accessible === null ||
            Array.isArray(accessible)) {
            return "malformed";
        }
        const lists = accessible;
        if (!Array.isArray(lists.directories) ||
            !lists.directories.every((name) => typeof name === "string") ||
            !Array.isArray(lists.files) ||
            !lists.files.every((name) => typeof name === "string")) {
            return "malformed";
        }
        observation.accessibleEntries = {
            directories: [...lists.directories],
            files: [...lists.files],
        };
    }
    if (Object.prototype.hasOwnProperty.call(entry, "fileExists")) {
        if (typeof entry.fileExists !== "boolean")
            return "malformed";
        observation.fileExists = entry.fileExists;
    }
    if (Object.prototype.hasOwnProperty.call(entry, "directoryExists")) {
        if (typeof entry.directoryExists !== "boolean")
            return "malformed";
        observation.directoryExists = entry.directoryExists;
    }
    if (Object.prototype.hasOwnProperty.call(entry, "stat")) {
        if (!["directory", "file", "missing"].includes(entry.stat)) {
            return "malformed";
        }
        observation.stat = entry.stat;
    }
    if (Object.prototype.hasOwnProperty.call(entry, "readFile")) {
        const read = entry.readFile;
        if (typeof read !== "object" || read === null || Array.isArray(read)) {
            return "malformed";
        }
        const result = read;
        if (result.ok === false && result.hash === undefined) {
            observation.readFile = { ok: false };
        }
        else if (result.ok === true &&
            typeof result.hash === "string" &&
            /^[0-9a-f]{64}$/.test(result.hash)) {
            observation.readFile = { hash: result.hash, ok: true };
        }
        else {
            return "malformed";
        }
    }
    if (Object.prototype.hasOwnProperty.call(entry, "realpath")) {
        const realpath = entry.realpath;
        if (typeof realpath !== "object" ||
            realpath === null ||
            Array.isArray(realpath)) {
            return "malformed";
        }
        const result = realpath;
        if (result.ok === false && result.path === undefined) {
            observation.realpath = { ok: false };
        }
        else if (result.ok === true &&
            typeof result.path === "string" &&
            node_path_1.default.isAbsolute(result.path)) {
            observation.realpath = { ok: true, path: node_path_1.default.resolve(result.path) };
        }
        else {
            return "malformed";
        }
    }
    if (Object.keys(observation).length === 0)
        return "malformed";
    return graphInputObservationCompatible(observation)
        ? observation
        : "conflicting";
}
/** Whether one predicate set can describe a single stable filesystem state. */
function graphInputObservationCompatible(observation) {
    const { accessibleEntries, directoryExists, fileExists, readFile, stat } = observation;
    const hasAccessibleEntries = accessibleEntries !== undefined &&
        (accessibleEntries.directories.length !== 0 ||
            accessibleEntries.files.length !== 0);
    if (hasAccessibleEntries &&
        (fileExists === true ||
            directoryExists === false ||
            (stat !== undefined && stat !== "directory") ||
            readFile?.ok === true)) {
        return false;
    }
    if (fileExists === true && directoryExists === true)
        return false;
    if (stat === "directory" &&
        (fileExists === true || directoryExists === false)) {
        return false;
    }
    if (stat === "file" && (fileExists === false || directoryExists === true)) {
        return false;
    }
    if (stat === "missing" && (fileExists === true || directoryExists === true)) {
        return false;
    }
    if (readFile?.ok === true &&
        (fileExists === false ||
            directoryExists === true ||
            (stat !== undefined && stat !== "file"))) {
        return false;
    }
    return true;
}
/** Parse graph-keyed machine-readable compiler proof-failure reasons. */
function parseGraphInputProofFailures(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const output = {};
    for (const [file, reason] of Object.entries(value)) {
        if (file.length === 0 ||
            typeof reason !== "string" ||
            !/^[a-z0-9-]{1,64}$/.test(reason)) {
            continue;
        }
        storeRecordEntry(output, file, reason);
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/** Parse graph-keyed compiler-time content/null observations. */
function parseGraphInputHashes(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const output = {};
    for (const [file, hash] of Object.entries(value)) {
        if (file.length === 0 ||
            (hash !== null &&
                (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)))) {
            continue;
        }
        storeRecordEntry(output, file, hash);
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/** Parse graph-keyed compiler-time physical/null identities. */
function parseGraphInputRealpaths(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
    }
    const output = {};
    for (const [file, realpath] of Object.entries(value)) {
        if (file.length === 0 ||
            (realpath !== null &&
                (typeof realpath !== "string" || !node_path_1.default.isAbsolute(realpath)))) {
            continue;
        }
        storeRecordEntry(output, file, realpath === null ? null : node_path_1.default.resolve(realpath));
    }
    return Object.keys(output).length === 0 ? undefined : output;
}
/**
 * Normalize an optional string-list envelope field (`dependenciesComplete`,
 * `hostInputs`, `volatile`, and the `globals`/`configs` graph sections), or
 * `undefined` when absent or carrying nothing usable.
 */
function parseFileList(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const files = value.filter((entry) => typeof entry === "string" && entry.length !== 0);
    return files.length === 0 ? undefined : files;
}
/**
 * Retain a literal wire key without invoking an inherited setter. The ordinary
 * record prototype and mutable, enumerable property shape remain compatible
 * with existing consumers and JSON serialization.
 */
function storeRecordEntry(record, key, value) {
    Object.defineProperty(record, key, {
        configurable: true,
        enumerable: true,
        value,
        writable: true,
    });
}
/** Type guard: true when `value` is a non-null, non-array object of strings. */
function isTextRecord(value) {
    return (typeof value === "object" &&
        value !== null &&
        !Array.isArray(value) &&
        Object.values(value).every((entry) => typeof entry === "string"));
}
//# sourceMappingURL=parseNativeTransformOutput.js.map