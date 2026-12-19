"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.projectWorkspaceGoEnvironmentFile = projectWorkspaceGoEnvironmentFile;
const node_path_1 = __importDefault(require("node:path"));
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const RuntimeFilesystem_1 = require("../../../launcher/internal/runtime/RuntimeFilesystem");
const GoEnvironmentReading_1 = require("./GoEnvironmentReading");
const GoToolResolution_1 = require("./GoToolResolution");
const PluginBuildEnvironmentWitness_1 = require("./PluginBuildEnvironmentWitness");
const isPathWithin_1 = require("./isPathWithin");
/**
 * Keep an external workspace GOENV observation under a path that survives
 * scratch cleanup. The first external native prefix anchors the remaining
 * spelling, so later links and parent components remain part of the lookup.
 *
 * @evidence contracts/common.md#principled-implementation The observation is moved only if the original and surviving lookups have the same signature; a disagreement refuses authority. Scratch-owned settings stay with their source and scratch owner.
 * @evidence contracts/common.md#clear-and-simple-design Reuses the native witness signature and the same cwd addressing as the Go environment reader.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Does not collapse POSIX parent components or substitute a lossy physical spelling.
 * @evidence contracts/common.md#meaningful-documentation Explains the survival boundary and which spelling is kept.
 * @evidence contracts/portability.md#os-neutral-implementation Uses native path identity for the existing prefix and preserves remaining POSIX path bytes, including for missing leaves.
 * @evidence contracts/performance.md#efficient-algorithms An explicit relative setting identifies one key. A relative default selects observed native paths under scratch, with a prefix walk and one metadata comparison per translated key.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The projection uses current scratch metadata for each observation.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Updates the caller's proof without retaining a path, descriptor or task.
 */
function projectWorkspaceGoEnvironmentFile(directory, env, evidence) {
    if (!GoEnvironmentReading_1.GoEnvironmentReading.hasRelativeFile(env))
        return evidence;
    const explicit = SidecarEnvironment_1.SidecarEnvironment.read(env, "GOENV");
    const prefix = `${directory}${node_path_1.default.sep}`;
    // Default discovery supplied the path when it recorded the file. Never
    // synthesize Go's default filename from the configuration root here.
    const files = explicit
        ? [GoToolResolution_1.GoToolResolution.workingPath(directory, explicit)]
        : [...evidence.keys()].filter((file) => file.startsWith(prefix));
    let projected = evidence;
    for (const file of files) {
        const previous = evidence.get(file);
        if (previous === undefined)
            continue;
        const surviving = survivingPath(directory, file);
        if (surviving === file)
            continue;
        if (projected === evidence)
            projected = new Map(evidence);
        projected.delete(file);
        if (surviving === undefined)
            continue;
        const current = new Map();
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(current, surviving);
        if (current.get(surviving) === previous)
            PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.join(projected, current);
        else
            PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.refuse(projected, surviving);
    }
    return projected;
}
/** Resolve only the scratch portion of the path and retain the external suffix. */
function survivingPath(scratch, file) {
    const prefix = `${scratch}${node_path_1.default.sep}`;
    if (!file.startsWith(prefix))
        return file === scratch ? undefined : file;
    const parts = file.slice(prefix.length).split(node_path_1.default.sep);
    let lookup = scratch;
    for (const [index, part] of parts.entries()) {
        lookup += node_path_1.default.sep + part;
        let physical;
        try {
            physical = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(lookup);
        }
        catch (error) {
            return RuntimeFilesystem_1.RuntimeFilesystem.isMissingPathError(error) ? undefined : file;
        }
        const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(physical);
        if (raw === undefined
            ? (0, isPathWithin_1.isPathWithin)(physical, scratch)
            : raw.subarray(0, Buffer.byteLength(prefix)).equals(Buffer.from(prefix)))
            continue;
        const suffix = parts.slice(index + 1);
        if (suffix.length === 0)
            return physical;
        const tail = suffix.join(node_path_1.default.sep);
        return raw === undefined
            ? physical + (physical.endsWith(node_path_1.default.sep) ? "" : node_path_1.default.sep) + tail
            : RuntimeFilesystem_1.RuntimeFilesystem.nativePathWitness(Buffer.concat([
                raw,
                Buffer.from((raw.at(-1) === 0x2f ? "" : "/") + tail),
            ]));
    }
    return undefined;
}
//# sourceMappingURL=projectWorkspaceGoEnvironmentFile.js.map