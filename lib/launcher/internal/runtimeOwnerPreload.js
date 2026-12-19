"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const SourceBuildCacheLayout_1 = require("../../plugin/internal/source/SourceBuildCacheLayout");
const ProcessOwnedDirectory_1 = require("./runtime/ProcessOwnedDirectory");
const systemRuntimeRunCanChange_1 = require("./runtime/systemRuntimeRunCanChange");
const withRuntimeDirectoryLock_1 = require("./runtime/withRuntimeDirectoryLock");
/**
 * Claim a ttsx run before another preload or the program can use its output.
 *
 * The launcher can be killed after it starts a child. The child must publish
 * its own owner record under the lock that default clean uses, so either clean
 * sees its live claim or the child fails before user code if clean removed the
 * run first. NODE_OPTIONS passes this preload to descendants as well. A child
 * without the inherited runtime manifest uses its own cache and claims no part
 * of the parent's run.
 */
const directory = process.env.TTSX_RUNTIME_RUN_DIR;
const manifest = process.env.TTSX_RUNTIME_MANIFEST;
const runtime = process.env.TTSX_RUNTIME_CACHE_DIR;
const runs = process.env.TTSX_RUNTIME_RUNS_DIR;
if (directory !== undefined &&
    manifest !== undefined &&
    manifest.length !== 0) {
    if (!node_path_1.default.isAbsolute(directory) ||
        runtime === undefined ||
        !node_path_1.default.isAbsolute(runtime) ||
        runs === undefined ||
        !node_path_1.default.isAbsolute(runs) ||
        node_path_1.default.dirname(directory) !== runs) {
        throw new Error(`ttsx: invalid runtime run directory: ${directory}`);
    }
    const encodedRoots = process.env.TTSX_RUNTIME_SYSTEM_PROJECTS;
    let systemProjectRoots;
    let canChange;
    if (encodedRoots !== undefined) {
        const roots = JSON.parse(encodedRoots);
        if (!Array.isArray(roots) ||
            roots.length === 0 ||
            !roots.every((root) => typeof root === "string" && node_path_1.default.isAbsolute(root)) ||
            runs !==
                node_path_1.default.join(runtime, SourceBuildCacheLayout_1.SourceBuildCacheLayout.RUNTIME_PROJECT_DIRNAME) ||
            (manifest !== node_path_1.default.join(directory, "runtime-manifest.json") &&
                manifest !== node_path_1.default.join(directory, "prebuild-manifest.json")))
            throw new Error(`ttsx: invalid system runtime run directory: ${directory}`);
        const projectRoots = roots;
        systemProjectRoots = projectRoots;
        canChange = (candidate) => (0, systemRuntimeRunCanChange_1.systemRuntimeRunCanChange)(candidate, runtime, projectRoots);
        if (!canChange(directory))
            throw new Error(`ttsx: unsafe runtime run directory: ${directory}`);
    }
    const claim = () => {
        if (canChange !== undefined) {
            if (!canChange(directory))
                throw new Error(`ttsx: unsafe runtime run directory: ${directory}`);
            const manifestEntry = node_fs_1.default.lstatSync(manifest);
            if (!manifestEntry.isFile() || manifestEntry.nlink !== 1)
                throw new Error(`ttsx: unsafe system runtime manifest: ${manifest}`);
        }
        const entry = node_fs_1.default.lstatSync(directory);
        if (!entry.isDirectory() || entry.isSymbolicLink()) {
            throw new Error(`ttsx: unsafe runtime run directory: ${directory}`);
        }
        ProcessOwnedDirectory_1.ProcessOwnedDirectory.admit(directory, process.pid, canChange);
    };
    (0, withRuntimeDirectoryLock_1.withRuntimeDirectoryLock)(runtime, claim, systemProjectRoots);
}
//# sourceMappingURL=runtimeOwnerPreload.js.map