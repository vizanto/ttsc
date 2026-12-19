"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseProjectInputSnapshot = parseProjectInputSnapshot;
const isAbsoluteLocalProjectInputPath_1 = require("./isAbsoluteLocalProjectInputPath");
/**
 * Parse and validate the JSON a native host printed for `project-inputs`.
 *
 * Every path in the snapshot (root, files, globs, reload files and directories)
 * must satisfy host-native absolute namespace admission; relative/empty paths
 * and Windows device namespaces are rejected with the plugin's name. This is
 * native namespace admission, not an existence, access or watcher-capability
 * check; silently dropping rejected declarations would hide an unsupported
 * dependency. Optional reload lists default to empty.
 *
 * These checks cover host-published input lists; the later merge reconstructs
 * declared alias lists from these spellings rather than trusting extra JSON.
 *
 * @evidence contracts/common.md#principled-implementation Unknown JSON is narrowed by required object and string-array checks, then native path admission; missing reload arrays receive the protocol's empty meaning.
 * @evidence contracts/common.md#clear-and-simple-design JSON syntax, snapshot shape and path admission are separate checks, yielding plugin-attributed errors before normalized arrays are returned.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Invalid published inputs throw instead of being silently dropped or replaced by guessed project paths.
 * @evidence contracts/common.md#meaningful-documentation Native prose describes invalid input effects, optional reload defaults and the later reconstruction of alias metadata.
 * @evidence contracts/portability.md#os-neutral-implementation The host-platform path classifier admits native drive/UNC or POSIX absolute input syntax and rejects device namespaces without case folding or shell interpretation.
 * @evidence contracts/performance.md#efficient-algorithms JSON parsing/property copying follows payload/field bytes; field-array checks and pair construction visit all declared paths before the first-invalid search. Native path classification adds each path's scan/normalization costs and temporary text; pair storage grows with path count, and this parser supplies no payload-byte ceiling.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Host output must be validated on this invocation; this parser does not coordinate repeated host production or retain an earlier snapshot.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Parsed values and validation arrays are local or returned, without persistent retention or acquired resources.
 */
function parseProjectInputSnapshot(text, plugin) {
    let value;
    try {
        value = JSON.parse(text);
    }
    catch (error) {
        throw new Error(`ttsc.project-inputs: ${plugin.name ?? plugin.binary} returned invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (typeof value !== "object" ||
        value === null ||
        typeof value.root !== "string" ||
        !isStringArray(value.files) ||
        !isStringArray(value.globs) ||
        (value.reloadDirectories !==
            undefined &&
            !isStringArray(value.reloadDirectories)) ||
        (value.reloadFiles !== undefined &&
            !isStringArray(value.reloadFiles))) {
        throw new Error(`ttsc.project-inputs: ${plugin.name ?? plugin.binary} returned an invalid snapshot`);
    }
    const snapshot = value;
    const invalid = [
        ["root", snapshot.root],
        ...snapshot.files.map((file) => ["file", file]),
        ...snapshot.globs.map((glob) => ["glob", glob]),
        ...(snapshot.reloadDirectories ?? []).map((directory) => ["reload directory", directory]),
        ...(snapshot.reloadFiles ?? []).map((file) => ["reload file", file]),
    ].find(([, location]) => location.length === 0 || !(0, isAbsoluteLocalProjectInputPath_1.isAbsoluteLocalProjectInputPath)(location));
    if (invalid !== undefined) {
        throw new Error(`ttsc.project-inputs: ${plugin.name ?? plugin.binary} returned an invalid snapshot: ${invalid[0]} ${JSON.stringify(invalid[1])} is not an absolute local path`);
    }
    return {
        ...snapshot,
        reloadDirectories: snapshot.reloadDirectories ?? [],
        reloadFiles: snapshot.reloadFiles ?? [],
    };
}
function isStringArray(value) {
    return (Array.isArray(value) && value.every((item) => typeof item === "string"));
}
//# sourceMappingURL=parseProjectInputSnapshot.js.map