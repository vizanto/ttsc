"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PluginDescriptorInputObserver = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const E2ETrace_1 = require("../../../internal/E2ETrace");
const RuntimeFilesystem_1 = require("./RuntimeFilesystem");
/**
 * Observe candidate and selected filesystem paths during isolated plugin
 * descriptor evaluation, producing the NDJSON records reported to the parent
 * loader.
 *
 * Within one synchronous resolution window (`createWindow`), ancestor
 * `lstatSync` queries and symlink-ancestor observations are shared across
 * sibling candidates so missing candidates do not walk from the filesystem root
 * on every probe. Missing candidates also skip redundant `statSync`,
 * `realpathSync.native`, and post-read signature walks because their absent
 * `lstatSync` already proves `hash = null` and `realpath = null`. Nothing is
 * retained across resolution windows: a subsequent resolution observes every
 * candidate and symlink ancestor afresh so mid-evaluation changes remain
 * detectable.
 *
 * @evidence contracts/common.md#principled-implementation Metadata signatures, content digests and physical targets are observed through native filesystem semantics; missing candidates carry their nearest existing ancestor's metadata, existing files bracket content and realpath reads with fresh before/after signatures, and symbolic-link ancestors are recorded separately so retargeting invalidates cache reuse.
 * @evidence contracts/common.md#clear-and-simple-design One internal namespace owns descriptor-input observation, window-local ancestor deduplication and injectable filesystem operations while installRuntimeHooks owns module resolution hooks and reporting channels.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unstable or unreadable observations record unstable=true rather than fabricating stability; nothing is shared across separate resolution windows, requirePresent checks still run on selected files, and production uses node:fs directly without monkey-patching globals.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state missing-path ancestor semantics, window-only sharing and absence of cross-resolution state; member comments describe each operation.
 * @evidence contracts/portability.md#os-neutral-implementation Native path resolution, bigint lstat/stat and native realpath preserve platform link and case behavior without POSIX-only assumptions.
 *
 * @evidenceExclude contracts/performance.md#efficient-algorithms Individual members state their traversal and syscall costs.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Individual members state what is shared per resolution window and dropped on return.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Individual members state window-local retention and immediate release.
 */
var PluginDescriptorInputObserver;
(function (PluginDescriptorInputObserver) {
    const DEFAULT_FS = {
        lstatSync: node_fs_1.default.lstatSync,
        statSync: node_fs_1.default.statSync,
        realpathSyncNative: RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness,
        readFileSync: RuntimeFilesystem_1.RuntimeFilesystem.readObservedRegularFile,
    };
    /** Stable public fingerprint for an existing directory candidate's kind. */
    const DIRECTORY_HASH = node_crypto_1.default
        .createHash("sha256")
        .update("ttsc:host-input:directory\0")
        .digest("hex");
    /**
     * Create a single-resolution observation window backed by `operations`.
     *
     * @evidence contracts/common.md#principled-implementation Observes each candidate's metadata signature, content hash and physical target, plus symlink ancestors, marking unstable on any contradiction or read-window movement.
     * @evidence contracts/common.md#clear-and-simple-design Isolates window-local ancestor caches and injectable filesystem operations in one factory with no cross-resolution state.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unreadable or broken links fail closed as unstable rather than synthesizing valid signatures; existing entries always bracket reads with fresh before/after metadata, and nothing survives the window.
     * @evidence contracts/common.md#meaningful-documentation States factory purpose, single-window scope and default node:fs operations.
     * @evidence contracts/portability.md#os-neutral-implementation Native bigint lstat/stat and realpathSync.native preserve OS path and link identity.
     * @evidence contracts/performance.md#efficient-algorithms Each missing candidate incurs one fresh lstatSync on itself and reuses window-cached ancestor lstatSync results for both upward missing-ancestor lookup and downward symlink-ancestor discovery, with zero statSync or realpathSync.native calls on missing paths. Existing files reuse their pre-read target kind without an extra statSync, bracket readFileSync and realpathSync.native with fresh metadata, and each symlink ancestor is observed once per window.
     * @evidence contracts/performance.md#reuse-equivalent-work Window-local ancestor inspections and symlink-ancestor observations are shared only across sibling candidates of one synchronous resolution window and discarded when the window returns. Subsequent resolutions observe every candidate and symlink ancestor afresh.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Window maps are owned solely by the returned Window object, discarded when the resolution returns, and synchronous filesystem calls retain no handles.
     */
    function createWindow(operations = {}) {
        const ops = resolveOperations(operations);
        const windowState = {
            ancestorInspections: new Map(),
            observedSymlinks: new Set(),
        };
        return {
            observe: (record, requirePresent = false, onInvalid) => observePath(ops, record, requirePresent, onInvalid, windowState),
        };
    }
    PluginDescriptorInputObserver.createWindow = createWindow;
    /**
     * Observe one path and every symbolic link among its lexical ancestors
     * outside a resolution-candidate batch, with no shared ancestor state.
     *
     * @evidence contracts/common.md#principled-implementation Takes fresh metadata, content and realpath observations for the requested path and any symbolic-link ancestors, marking unstable on any contradiction or read-window movement.
     * @evidence contracts/common.md#clear-and-simple-design Shares the same native observation core as createWindow without allocating a cross-candidate cache.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Performs no cross-call reuse and never skips requirePresent checks on selected files.
     * @evidence contracts/common.md#meaningful-documentation States unbatched single-path observation semantics.
     * @evidence contracts/portability.md#os-neutral-implementation Uses native path resolution, bigint lstat/stat and native realpath.
     * @evidence contracts/performance.md#efficient-algorithms Skips redundant statSync, realpathSync.native and second upward walk on missing paths and avoids redundant isDirectory statSync on existing paths; performs one linear walk over lexical ancestors.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Single-path observation retains no cache and reuses no prior candidate observations.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Returns caller-owned arrays and retains no state or handles.
     */
    function observe(record, requirePresent = false, onInvalid, operations = {}) {
        return observePath(resolveOperations(operations), record, requirePresent, onInvalid, undefined);
    }
    PluginDescriptorInputObserver.observe = observe;
    function resolveOperations(operations) {
        if (operations.lstatSync === undefined &&
            operations.statSync === undefined &&
            operations.realpathSyncNative === undefined &&
            operations.readFileSync === undefined) {
            return DEFAULT_FS;
        }
        return {
            lstatSync: operations.lstatSync ?? DEFAULT_FS.lstatSync,
            statSync: operations.statSync ?? DEFAULT_FS.statSync,
            realpathSyncNative: operations.realpathSyncNative ?? DEFAULT_FS.realpathSyncNative,
            readFileSync: operations.readFileSync ?? DEFAULT_FS.readFileSync,
        };
    }
    function inspectPath(ops, target, cache) {
        if (cache !== undefined) {
            const cached = cache.get(target);
            if (cached !== undefined)
                return cached;
        }
        let result;
        try {
            const link = ops.lstatSync(target, { bigint: true });
            const isSymlink = link.isSymbolicLink();
            if (isSymlink) {
                let resolvedTarget;
                try {
                    resolvedTarget = ops.statSync(target, { bigint: true });
                }
                catch {
                    // A broken link's own metadata cannot expose its target appearing
                    // and disappearing during evaluation. Decline cache proof instead.
                    result = { exists: true, broken: true, isSymlink: true };
                    cache?.set(target, result);
                    return result;
                }
                result = {
                    exists: true,
                    broken: false,
                    isDirectory: resolvedTarget.isDirectory(),
                    isFile: resolvedTarget.isFile(),
                    isSymlink: true,
                    metaSuffix: formatMetadataSuffix(link, resolvedTarget),
                };
            }
            else {
                result = {
                    exists: true,
                    broken: false,
                    isDirectory: link.isDirectory(),
                    isFile: link.isFile(),
                    isSymlink: false,
                    metaSuffix: formatMetadataSuffix(link, link),
                };
            }
        }
        catch (error) {
            result = {
                exists: false,
                error: !RuntimeFilesystem_1.RuntimeFilesystem.isMissingPathError(error),
            };
        }
        cache?.set(target, result);
        return result;
    }
    function observeMetadata(ops, requested, ancestorCache, preObserved) {
        // Always inspect the requested path itself fresh unless the caller just
        // inspected it in this same step (e.g. a symlink ancestor check).
        const own = preObserved ?? inspectPath(ops, requested, undefined);
        if (own.exists) {
            if (own.broken) {
                return {
                    exists: true,
                    isDirectory: false,
                    missing: false,
                    signature: undefined,
                };
            }
            return {
                exists: true,
                isDirectory: own.isDirectory,
                isFile: own.isFile,
                missing: false,
                signature: `${node_path_1.default.relative(requested, requested)}:${own.metaSuffix}`,
            };
        }
        if (own.error) {
            return {
                exists: false,
                isDirectory: false,
                missing: false,
                signature: undefined,
            };
        }
        let current = node_path_1.default.dirname(requested);
        if (current === requested) {
            return {
                exists: false,
                isDirectory: false,
                missing: true,
                signature: undefined,
            };
        }
        for (;;) {
            const ancestor = inspectPath(ops, current, ancestorCache);
            if (ancestor.exists) {
                if (ancestor.broken) {
                    return {
                        exists: false,
                        isDirectory: false,
                        missing: true,
                        signature: undefined,
                    };
                }
                return {
                    exists: false,
                    isDirectory: false,
                    missing: true,
                    signature: `${node_path_1.default.relative(current, requested)}:${ancestor.metaSuffix}`,
                };
            }
            if (ancestor.error) {
                return {
                    exists: false,
                    isDirectory: false,
                    missing: true,
                    signature: undefined,
                };
            }
            const parent = node_path_1.default.dirname(current);
            if (parent === current) {
                return {
                    exists: false,
                    isDirectory: false,
                    missing: true,
                    signature: undefined,
                };
            }
            current = parent;
        }
    }
    function readContentHash(ops, file) {
        try {
            const content = ops.readFileSync(file);
            return content === undefined
                ? null
                : node_crypto_1.default.createHash("sha256").update(content).digest("hex");
        }
        catch {
            return null;
        }
    }
    function realpathOf(ops, file) {
        try {
            return ops.realpathSyncNative(file);
        }
        catch {
            return null;
        }
    }
    function observeOnce(ops, record, requirePresent, ancestorCache, preObserved) {
        try {
            const requested = node_path_1.default.resolve(record.resolved);
            const before = observeMetadata(ops, requested, ancestorCache, preObserved);
            const beforeSignature = before.signature;
            let observedHash;
            let observedRealpath;
            let afterSignature;
            if (before.missing) {
                // lstatSync(requested) just reported ENOENT/ENOTDIR: neither content
                // nor physical target exists, so there is no content read to bracket.
                observedHash = null;
                observedRealpath = null;
                afterSignature = beforeSignature;
            }
            else if (before.exists && beforeSignature !== undefined) {
                observedHash = before.isDirectory
                    ? DIRECTORY_HASH
                    : before.isFile
                        ? readContentHash(ops, requested)
                        : null;
                observedRealpath = realpathOf(ops, requested);
                afterSignature = observeMetadata(ops, requested, undefined).signature;
            }
            else {
                // Broken symlink or non-missing stat error: already unstable.
                observedHash = null;
                observedRealpath = realpathOf(ops, requested);
                afterSignature = undefined;
            }
            const unstable = record.unstable === true ||
                (requirePresent &&
                    (observedHash === null || observedRealpath === null)) ||
                beforeSignature === undefined ||
                afterSignature === undefined ||
                beforeSignature !== afterSignature ||
                (record.hash !== undefined && record.hash !== observedHash) ||
                (record.realpath !== undefined &&
                    record.realpath !== observedRealpath) ||
                (record.signature !== undefined && record.signature !== afterSignature);
            // A missing path's signature is its nearest existing ancestor's metadata,
            // so a write anywhere in that ancestor refuses the proof; the trace names
            // which observation moved.
            if (unstable)
                E2ETrace_1.E2ETrace.capabilityResolution("plugin-descriptor-input-unstable", {
                    resolved: record.resolved,
                    recordedSignature: record.signature,
                    beforeSignature,
                    afterSignature,
                    hashChanged: record.hash !== undefined && record.hash !== observedHash,
                });
            return {
                line: `${JSON.stringify({
                    ...record,
                    hash: observedHash,
                    realpath: observedRealpath,
                    ...(unstable ? { unstable: true } : { signature: afterSignature }),
                })}\n`,
                missing: before.missing,
            };
        }
        catch {
            // Dependency reporting is advisory to cache reuse; the selected entry is
            // still retained by the parent if this side channel cannot observe it.
            return { line: undefined, missing: false };
        }
    }
    function observePath(ops, record, requirePresent, onInvalid, windowState) {
        const lines = [];
        const push = (result) => {
            if (result.line !== undefined) {
                lines.push(result.line);
            }
            else {
                onInvalid?.();
            }
            return result.missing;
        };
        const resolved = node_path_1.default.resolve(record.resolved);
        const missing = push(observeOnce(ops, record, requirePresent, windowState?.ancestorInspections));
        const parsed = node_path_1.default.parse(resolved);
        let current = parsed.root;
        const relative = node_path_1.default.relative(parsed.root, resolved);
        for (const segment of relative.split(node_path_1.default.sep).slice(0, -1)) {
            if (segment === "")
                continue;
            current = node_path_1.default.join(current, segment);
            const info = inspectPath(ops, current, windowState?.ancestorInspections);
            if (!info.exists)
                break;
            if (info.isSymlink) {
                if (windowState !== undefined) {
                    if (windowState.observedSymlinks.has(current))
                        continue;
                    windowState.observedSymlinks.add(current);
                }
                push(observeOnce(ops, { resolved: current }, false, windowState?.ancestorInspections, info));
            }
        }
        return { lines, missing };
    }
    function formatMetadataSuffix(link, target) {
        return [
            link.dev,
            link.ino,
            link.mode,
            link.size,
            link.mtimeNs,
            link.ctimeNs,
            target.dev,
            target.ino,
            target.mode,
            target.size,
            target.mtimeNs,
            target.ctimeNs,
        ].join(":");
    }
})(PluginDescriptorInputObserver || (exports.PluginDescriptorInputObserver = PluginDescriptorInputObserver = {}));
//# sourceMappingURL=PluginDescriptorInputObserver.js.map