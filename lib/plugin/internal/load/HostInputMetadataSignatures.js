"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HostInputMetadataSignatures = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
/**
 * Observe host-input metadata signatures that survive content-preserving reads
 * while exposing A-B-A replacement.
 *
 * Missing paths are tied to the nearest existing ancestor whose directory
 * metadata changes when the missing branch appears or disappears. Within one
 * synchronous observation batch (`createBatch` / `observeAll`), per-path
 * `lstatSync` and symlink-target `statSync` inspections are shared so sibling
 * missing candidates do not repeatedly stat every shared ancestor. Nothing is
 * retained across batches: bracketing callers create separate batches before
 * and after the observed read.
 *
 * @evidence contracts/common.md#principled-implementation Bigint lstatSync and symlink-target statSync capture link and target identity, size and both timestamps; broken links and non-missing filesystem errors return undefined so cache proofs fail closed rather than fabricating stability.
 * @evidence contracts/common.md#clear-and-simple-design One shared helper owns metadata-signature formatting and batch-local ancestor deduplication for both project-host snapshotting and runtime descriptor-config bracketing.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Ancestor sharing lives only inside a single synchronous batch and never crosses before/after observation brackets; production defaults directly to node:fs without monkey-patching globals.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe nearest-ancestor binding, broken-link refusal and single-batch scope; members document their individual contracts.
 * @evidence contracts/portability.md#os-neutral-implementation Native path resolution, relative path calculation, dirname root termination and bigint lstat/stat preserve platform link and case behavior without POSIX-only assumptions.
 *
 * @evidenceExclude contracts/performance.md#efficient-algorithms Individual members state their traversal and syscall costs.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Individual members state batch-local sharing and non-persistence across brackets.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Individual members state batch-local retention and immediate release.
 */
var HostInputMetadataSignatures;
(function (HostInputMetadataSignatures) {
    const DEFAULT_FS = {
        lstatSync: node_fs_1.default.lstatSync,
        statSync: node_fs_1.default.statSync,
    };
    /**
     * Create a single-observation-point signature batch backed by `operations`.
     *
     * @evidence contracts/common.md#principled-implementation Inspects each distinct path at most once with bigint lstatSync and symlink-target statSync, failing closed on broken links or unreadable ancestors.
     * @evidence contracts/common.md#clear-and-simple-design Isolates batch-local inspection storage in one factory with no module-level cache.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Nothing persists past the returned batch, and production calls node:fs directly.
     * @evidence contracts/common.md#meaningful-documentation States factory scope and default node:fs operations.
     * @evidence contracts/portability.md#os-neutral-implementation Uses native path operations and bigint lstat/stat across platforms.
     * @evidence contracts/performance.md#efficient-algorithms Deduplicates repeated ancestor lstatSync calls across missing candidates and duplicate inputs within one batch in linear time over distinct visited paths.
     * @evidence contracts/performance.md#reuse-equivalent-work Shares inspections strictly within one synchronous observation point; bracketing callers create separate batches before and after reads.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The inspection map belongs exclusively to the returned Batch and holds no file descriptors or cross-call state.
     */
    function createBatch(operations = {}) {
        const ops = operations.lstatSync === undefined && operations.statSync === undefined
            ? DEFAULT_FS
            : {
                lstatSync: operations.lstatSync ?? DEFAULT_FS.lstatSync,
                statSync: operations.statSync ?? DEFAULT_FS.statSync,
            };
        const cache = new Map();
        return {
            signature: (file) => observeSignature(ops, cache, file),
        };
    }
    HostInputMetadataSignatures.createBatch = createBatch;
    /**
     * Observe metadata signatures for every path in `files` within one shared
     * synchronous batch, returning `undefined` if any entry cannot be proved.
     *
     * @evidence contracts/common.md#principled-implementation Maps every resolved path to its bigint metadata signature and returns undefined immediately if any path hits a broken link or unreadable filesystem error.
     * @evidence contracts/common.md#clear-and-simple-design Wraps one call-local batch over the input list so bracketing callers never share state across before/after reads.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Fails closed on any unprovable entry instead of omitting it from the returned map.
     * @evidence contracts/common.md#meaningful-documentation States batch observation and fail-closed undefined return.
     * @evidence contracts/portability.md#os-neutral-implementation Uses native path resolution and platform bigint stat semantics.
     * @evidence contracts/performance.md#efficient-algorithms Visits each input once and stats each distinct path or missing-candidate ancestor at most once per call, avoiding O(N * depth) repeated ancestor lstatSync storms.
     * @evidence contracts/performance.md#reuse-equivalent-work Reuses ancestor inspections strictly within this single call; subsequent calls observe the filesystem afresh.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The batch map is discarded on return; only the caller-owned signature record escapes.
     */
    function observeAll(files, operations = {}) {
        const batch = createBatch(operations);
        const output = {};
        for (const file of files) {
            const requested = node_path_1.default.resolve(file);
            const signature = batch.signature(requested);
            if (signature === undefined)
                return undefined;
            output[requested] = signature;
        }
        return output;
    }
    HostInputMetadataSignatures.observeAll = observeAll;
    function inspectPath(ops, cache, target) {
        const cached = cache.get(target);
        if (cached !== undefined)
            return cached;
        let inspection;
        try {
            const link = ops.lstatSync(target, { bigint: true });
            let resolvedTarget = link;
            if (link.isSymbolicLink()) {
                try {
                    resolvedTarget = ops.statSync(target, { bigint: true });
                }
                catch {
                    // A broken link's own metadata cannot expose its target appearing
                    // and disappearing during evaluation. Decline cache proof instead.
                    inspection = { kind: "invalid" };
                    cache.set(target, inspection);
                    return inspection;
                }
            }
            inspection = {
                kind: "present",
                suffix: [
                    link.dev,
                    link.ino,
                    link.mode,
                    link.size,
                    link.mtimeNs,
                    link.ctimeNs,
                    resolvedTarget.dev,
                    resolvedTarget.ino,
                    resolvedTarget.mode,
                    resolvedTarget.size,
                    resolvedTarget.mtimeNs,
                    resolvedTarget.ctimeNs,
                ].join(":"),
            };
        }
        catch (error) {
            inspection = isMissingPathError(error)
                ? { kind: "missing" }
                : { kind: "invalid" };
        }
        cache.set(target, inspection);
        return inspection;
    }
    function observeSignature(ops, cache, file) {
        const requested = node_path_1.default.resolve(file);
        let current = requested;
        for (;;) {
            const inspection = inspectPath(ops, cache, current);
            if (inspection.kind === "present") {
                return `${node_path_1.default.relative(current, requested)}:${inspection.suffix}`;
            }
            if (inspection.kind === "invalid")
                return undefined;
            const parent = node_path_1.default.dirname(current);
            if (parent === current)
                return undefined;
            current = parent;
        }
    }
    function isMissingPathError(error) {
        const code = error?.code;
        return code === "ENOENT" || code === "ENOTDIR";
    }
})(HostInputMetadataSignatures || (exports.HostInputMetadataSignatures = HostInputMetadataSignatures = {}));
//# sourceMappingURL=HostInputMetadataSignatures.js.map