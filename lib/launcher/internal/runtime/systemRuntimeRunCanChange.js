"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemRuntimeRunCanChange = systemRuntimeRunCanChange;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const RuntimeTrash_1 = require("../../../internal/RuntimeTrash");
const systemTempOutsideProject_1 = require("../../../internal/systemTempOutsideProject");
const SourceBuildCacheLayout_1 = require("../../../plugin/internal/source/SourceBuildCacheLayout");
const RuntimeFilesystem_1 = require("./RuntimeFilesystem");
/**
 * Requalify runtime runs, build storage and trash before mutation. Existing
 * directories must keep their ordinary physical spelling and remain outside
 * current project boundaries.
 *
 * @evidence contracts/common.md#principled-implementation The ordinary index and run use exact native identities. Project markers and selected roots are checked at the run, where ownership can change after cache selection.
 * @evidence contracts/common.md#clear-and-simple-design System callers share one optional mutation guard across claim and cleanup. Explicit cache callers retain their own policy.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A former owner record cannot authorize an alias, a project tree or an unobservable run.
 * @evidence contracts/common.md#meaningful-documentation Describes current qualification and the absent-run claim case.
 * @evidence contracts/portability.md#os-neutral-implementation Native lstat and lossless realpath distinguish ordinary POSIX and Windows directories from links and junctions.
 * @evidence contracts/performance.md#efficient-algorithms Native probes and project ancestry checks examine only the nominated path and its ancestors.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A later mutation needs current evidence.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The predicate writes nothing and acquires no handle.
 */
function systemRuntimeRunCanChange(directory, runtimeRoot, projectRoots) {
    const index = node_path_1.default.join(runtimeRoot, SourceBuildCacheLayout_1.SourceBuildCacheLayout.RUNTIME_PROJECT_DIRNAME);
    const relative = node_path_1.default.relative(runtimeRoot, directory);
    if (node_path_1.default.join(runtimeRoot, relative) !== directory)
        return false;
    const [first, second, ...rest] = relative.split(node_path_1.default.sep);
    const inStore = first === SourceBuildCacheLayout_1.SourceBuildCacheLayout.RUNTIME_BUILD_CACHE_DIRNAME &&
        (second === undefined ||
            second === RuntimeTrash_1.RuntimeTrash.DIRNAME ||
            /^[0-9a-f]{64}\.(?:pending|environment)$/.test(second));
    if (first !== RuntimeTrash_1.RuntimeTrash.DIRNAME &&
        !inStore &&
        !(first === node_path_1.default.basename(index) &&
            second !== undefined &&
            (rest.length === 0 ||
                rest[0] === "fs" ||
                rest[0] === "deps" ||
                rest[0] === "parks")))
        return false;
    try {
        if (!node_fs_1.default.lstatSync(runtimeRoot).isDirectory() ||
            RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(runtimeRoot) !== runtimeRoot ||
            !systemTempOutsideProject_1.systemTempOutsideProject.allowsChild(directory, projectRoots))
            return false;
        for (let current = directory; current !== runtimeRoot; current = node_path_1.default.dirname(current)) {
            const entry = node_fs_1.default.lstatSync(current, { throwIfNoEntry: false });
            if (entry !== undefined &&
                (!entry.isDirectory() ||
                    RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(current) !== current))
                return false;
        }
        return true;
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=systemRuntimeRunCanChange.js.map