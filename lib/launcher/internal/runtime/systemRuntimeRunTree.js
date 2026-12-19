"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemRuntimeRunTree = systemRuntimeRunTree;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const systemTempOutsideProject_1 = require("../../../internal/systemTempOutsideProject");
const isPathWithin_1 = require("../../../plugin/internal/source/isPathWithin");
const readPosixDirectoryEntries_1 = require("../../../plugin/internal/source/readPosixDirectoryEntries");
const RuntimeFilesystem_1 = require("./RuntimeFilesystem");
const RuntimeProjectMarker_1 = require("./RuntimeProjectMarker");
/**
 * Qualify a complete runtime run before moving or deleting its tree. A project
 * may have appeared below the recorded run. The compiler can also have copied
 * an imported JSON project marker into its own output. Such a marker requires
 * the original emit's provenance and matching current file bytes.
 *
 * @evidence contracts/common.md#principled-implementation The current run guard establishes its native identity and selected roots. Its tree scan refuses unrelated project markers and checks the observed source and output bytes for compiler-owned markers.
 * @evidence contracts/common.md#clear-and-simple-design One run-tree classification serves cleanup and replacement. Absent runs can still be claimed and explicit storage uses the caller's authority.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts An unknown emit, unproved copy, aliased marker or unreadable tree cannot authorize recursive removal.
 * @evidence contracts/common.md#meaningful-documentation Describes why a marker within a legitimate emit can occur and the proof needed for it.
 * @evidence contracts/portability.md#os-neutral-implementation Native directory entries distinguish traversal from links. Absolute emit and source paths use native components.
 * @evidence contracts/performance.md#efficient-algorithms Explicit storage costs no scan. A system mutation walks the run once, reads each consulted provenance record once, and compares only the bytes of its actual marker pairs.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each mutation needs current physical ownership and marker bytes.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The traversal and provenance records live only within one check and acquire no retained handles.
 */
function systemRuntimeRunTree(run, canChange) {
    if (canChange === undefined)
        return "ordinary";
    if (!canChange(run))
        return "protected";
    try {
        if (node_fs_1.default.lstatSync(run, { throwIfNoEntry: false }) === undefined)
            return "ordinary";
        const pending = [run];
        const records = new Map();
        let emittedMarker = false;
        while (pending.length !== 0) {
            const directory = pending.pop();
            const entries = process.platform === "win32"
                ? node_fs_1.default.readdirSync(directory, { withFileTypes: true })
                : (0, readPosixDirectoryEntries_1.readPosixDirectoryEntries)(directory);
            for (const entry of entries) {
                const name = entry.name.toString();
                if (Buffer.isBuffer(entry.name) &&
                    !Buffer.from(name).equals(entry.name))
                    return "protected";
                const target = node_path_1.default.join(directory, name);
                if (systemTempOutsideProject_1.systemTempOutsideProject.isProjectMarker(name)) {
                    if (!entry.isFile() || !matchesEmittedMarker(run, target, records))
                        return "protected";
                    emittedMarker = true;
                }
                if (entry.isDirectory())
                    pending.push(target);
            }
        }
        return emittedMarker ? "emitted-marker" : "ordinary";
    }
    catch {
        return "protected";
    }
}
/** Match a current JSON marker against the producer's exact output witness. */
function matchesEmittedMarker(run, output, records) {
    if (node_path_1.default.extname(output).toLowerCase() !== ".json")
        return false;
    const [area, key, generation] = node_path_1.default.relative(run, output).split(node_path_1.default.sep);
    const metadata = area === "fs"
        ? node_path_1.default.join(run, "runtime-manifest.json")
        : area === "deps" &&
            /^[0-9a-f]{16}$/.test(key ?? "") &&
            /^gen-[0-9a-f]{32}$/.test(generation ?? "")
            ? node_path_1.default.join(run, "deps", key + ".json")
            : undefined;
    if (metadata === undefined)
        return false;
    let record = records.get(metadata);
    if (record === undefined) {
        const entry = node_fs_1.default.lstatSync(metadata);
        if (!entry.isFile() || entry.nlink !== 1)
            return false;
        const contents = RuntimeFilesystem_1.RuntimeFilesystem.readObservedRegularFile(metadata, true);
        if (contents === undefined)
            return false;
        const parsed = JSON.parse(contents.toString("utf8"));
        if (typeof parsed !== "object" || parsed === null)
            return false;
        record = parsed;
        records.set(metadata, record);
    }
    if (area === "fs"
        ? record.depCacheDir !== node_path_1.default.join(run, "deps") ||
            typeof record.emitDir !== "string" ||
            !node_path_1.default.isAbsolute(record.emitDir) ||
            !(0, isPathWithin_1.isPathWithin)(record.emitDir, node_path_1.default.join(run, "fs")) ||
            !(0, isPathWithin_1.isPathWithin)(output, record.emitDir)
        : typeof record.generation !== "string" ||
            "gen-" + record.generation !== generation)
        return false;
    return RuntimeProjectMarker_1.RuntimeProjectMarker.matches(output, record.emittedSources?.[output], record.emittedProjectMarkers?.[output]);
}
//# sourceMappingURL=systemRuntimeRunTree.js.map