"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemRuntimeCachePath = systemRuntimeCachePath;
exports.pinSystemRuntimeCachePath = pinSystemRuntimeCachePath;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const RuntimeTrash_1 = require("../../../internal/RuntimeTrash");
const systemTempOutsideProject_1 = require("../../../internal/systemTempOutsideProject");
const SourceBuildCacheLayout_1 = require("../../../plugin/internal/source/SourceBuildCacheLayout");
const DependencyBuildLockProtocol_1 = require("./DependencyBuildLockProtocol");
const RuntimeFilesystem_1 = require("./RuntimeFilesystem");
/**
 * Locate the existing or prospective ttsx cache within verified system temp.
 * The caller supplies a physical temporary directory outside the project. Each
 * existing child must be an ordinary directory before the caller may create the
 * runtime root. The run index, trash directories and sibling lock also require
 * ordinary directory entries. These observations require stable names.
 *
 * @evidence contracts/common.md#principled-implementation The predictable runtime and lock coordinates are checked without following links before use, so a safe system parent does not authorize redirected cache writes.
 * @evidence contracts/common.md#clear-and-simple-design The helper computes and validates the fallback path. Runtime creation and lock admission remain with their existing owners.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Native metadata distinguishes absent names, links and ordinary directories. No attempted write supplies the validation result.
 * @evidence contracts/common.md#meaningful-documentation The prose states the verified parent premise, the checked children, and the path stability limit.
 * @evidence contracts/portability.md#os-neutral-implementation Native path construction and lstat observe POSIX links and Windows junctions without an assumed separator or case policy.
 * @evidence contracts/performance.md#efficient-algorithms Hashing consumes the project path bytes and a fixed set of metadata observations validate the candidate without enumerating its contents.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A new call needs current directory information.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The function acquires no handles and writes nothing.
 */
function systemRuntimeCachePath(root, temporary) {
    const parent = node_path_1.default.join(temporary, "ttsc-ttsx");
    const key = node_crypto_1.default
        .createHash("sha256")
        .update(root)
        .digest("hex")
        .slice(0, 16);
    const fallback = node_path_1.default.join(parent, key);
    const lock = `${fallback}.lock`;
    const retired = node_path_1.default.join(lock, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_RETIRED_DIR);
    for (const candidate of [
        parent,
        fallback,
        node_path_1.default.join(fallback, SourceBuildCacheLayout_1.SourceBuildCacheLayout.RUNTIME_PROJECT_DIRNAME),
        lock,
        retired,
        ...trashPaths(fallback),
    ]) {
        const entry = node_fs_1.default.lstatSync(candidate, { throwIfNoEntry: false });
        if (entry !== undefined && !entry.isDirectory())
            throw new UnsafeSystemRuntimeCacheDirectory(candidate);
    }
    return fallback;
}
/**
 * Create each missing child under its observed physical parent. A cache or lock
 * that overlaps a known project leaves this temp candidate ineligible. An
 * existing alias also excludes the candidate before creation starts. Revalidate
 * native identities before creation and again before returning. These checks do
 * not hold a directory handle across a namespace change.
 *
 * @evidence contracts/common.md#principled-implementation The qualified temp parent and deterministic children keep their exact physical spellings. Known project roots exclude storage and its sibling lock before creation.
 * @evidence contracts/common.md#clear-and-simple-design The existing layout check owns ordinary-directory admission, and this operation owns nonrecursive creation and postflight.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing entries alone may be created. An existing alias or a failed recheck cannot authorize a run claim.
 * @evidence contracts/common.md#meaningful-documentation Describes candidate ineligibility, checked placement and the native namespace premise.
 * @evidence contracts/portability.md#os-neutral-implementation Native realpath qualifies physical names. POSIX byte witnesses retain project ancestry that cannot round-trip through a string.
 * @evidence contracts/performance.md#efficient-algorithms Each nominated root and cache component needs a bounded number of native observations without directory enumeration.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Current filesystem observations qualify every acquisition.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The cache persists for later runs. A failed acquisition can leave an ordinary cache parent created earlier. This function acquires no open descriptor or run lease.
 */
function pinSystemRuntimeCachePath(root, temporary, projectRoots) {
    let fallback;
    try {
        requirePhysical(temporary);
        fallback = systemRuntimeCachePath(root, temporary);
    }
    catch (error) {
        if (error instanceof UnsafeSystemRuntimeCacheDirectory)
            return undefined;
        throw error;
    }
    const parent = node_path_1.default.dirname(fallback);
    const lock = `${fallback}.lock`;
    const index = node_path_1.default.join(fallback, SourceBuildCacheLayout_1.SourceBuildCacheLayout.RUNTIME_PROJECT_DIRNAME);
    const retired = node_path_1.default.join(lock, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_RETIRED_DIR);
    const roots = [root, ...projectRoots];
    const eligible = () => [fallback, index, lock, retired, ...trashPaths(fallback)].every((directory) => systemTempOutsideProject_1.systemTempOutsideProject.allowsChild(directory, roots));
    if (!eligible())
        return undefined;
    for (const [current, next] of [
        [temporary, parent],
        [parent, fallback],
    ]) {
        systemRuntimeCachePath(root, temporary);
        requirePhysical(current);
        try {
            node_fs_1.default.mkdirSync(next);
        }
        catch (error) {
            if (error.code !== "EEXIST")
                throw error;
        }
        requirePhysical(next);
    }
    systemRuntimeCachePath(root, temporary);
    requirePhysical(fallback);
    if (!eligible())
        return undefined;
    requireWritableParent(index);
    requireWritableParent(lock);
    requireWritableParent(retired);
    return fallback;
}
/** List the runtime trash and the store ancestry that a drain can traverse. */
function trashPaths(runtimeRoot) {
    const store = node_path_1.default.join(runtimeRoot, SourceBuildCacheLayout_1.SourceBuildCacheLayout.RUNTIME_BUILD_CACHE_DIRNAME);
    return [
        node_path_1.default.join(runtimeRoot, RuntimeTrash_1.RuntimeTrash.DIRNAME),
        store,
        node_path_1.default.join(store, RuntimeTrash_1.RuntimeTrash.DIRNAME),
    ];
}
/** Check the first existing directory that would receive a claim write. */
function requireWritableParent(directory) {
    let parent = directory;
    while (node_fs_1.default.lstatSync(parent, { throwIfNoEntry: false }) === undefined)
        parent = node_path_1.default.dirname(parent);
    node_fs_1.default.accessSync(parent, node_fs_1.default.constants.W_OK | node_fs_1.default.constants.X_OK);
}
/** Refuse link-following as proof of the selected physical directory. */
function requirePhysical(directory) {
    if (!node_fs_1.default.lstatSync(directory).isDirectory() ||
        RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(directory) !== directory)
        throw new UnsafeSystemRuntimeCacheDirectory(directory);
}
class UnsafeSystemRuntimeCacheDirectory extends Error {
    constructor(directory) {
        super(`ttsx: unsafe system runtime cache directory: ${directory}`);
    }
}
//# sourceMappingURL=systemRuntimeCachePath.js.map