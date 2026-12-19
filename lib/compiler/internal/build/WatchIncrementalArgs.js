"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WatchIncrementalArgs = void 0;
const node_path_1 = __importDefault(require("node:path"));
/**
 * Shared policy for session-private TypeScript-Go incremental build state in
 * watch cycles.
 *
 * Both analysis-only watches (`check.tsbuildinfo`) and emitting watches
 * (`emit.tsbuildinfo`) keep upstream incremental state in one session-owned
 * directory outside the project so concurrent watches never share state and the
 * project tree stays untouched (#1866). User-declared `incremental`,
 * `composite`, `tsBuildInfoFile`, or private output isolation always retain
 * precedence. Explicit user `listEmittedFiles` also stays non-incremental in
 * both check and emit watches so printed `TSFILE:` output matches a full run
 * and never leaks session-private build-info paths.
 *
 * @evidence contracts/common.md#principled-implementation Effective compiler options and output isolation gates decide whether private upstream incremental flags apply, preserving user-authored options verbatim.
 * @evidence contracts/common.md#clear-and-simple-design One shared namespace owns incremental argument selection and private build-info output filtering for both check and emit watch lanes.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Only upstream `--incremental` and `--tsBuildInfoFile` flags are used; no diagnostic or emit result is cached outside the compiler.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains check versus emit state files, user-option precedence and explicit `listEmittedFiles` preservation.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The grouping has no native call of its own; members document path normalization individually.
 * @evidenceExclude contracts/performance.md#efficient-algorithms Each member owns its own bounded decision or linear output filter.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This namespace computes per-invocation flags; the watch session owns the retained state file.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources No handle, timer or history is held by this namespace.
 */
var WatchIncrementalArgs;
(function (WatchIncrementalArgs) {
    /**
     * Select `--incremental true --tsBuildInfoFile <file>` when the session
     * supplied a private build-info file and neither the user's effective options
     * nor private output isolation claims incremental state or emitted-file
     * listing.
     *
     * @evidence contracts/common.md#principled-implementation User-configured incremental, composite, build-info, listEmittedFiles and private isolation options suppress internal injection; unreadable effective options conservatively decline injection.
     * @evidence contracts/common.md#clear-and-simple-design One pure predicate serves both `runWatchTypeCheck` and `runTsgoBuild`.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unreadable options return no flags instead of guessing; no user option is overwritten.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the exact suppression gates.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The supplied native path passes through unchanged as one argv element.
     * @evidence contracts/performance.md#efficient-algorithms Fixed scalar/option checks allocate at most a four-element argv array.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Computes invocation flags without retaining state.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Returns a small call-local array and retains nothing.
     */
    function select(options, effective, buildInfoFile) {
        if (buildInfoFile === undefined || effective === null)
            return [];
        if (options.privateOutputDestinations !== undefined ||
            options.isolateOutputsTo !== undefined)
            return [];
        if (effective("incremental") !== undefined ||
            effective("composite") === true ||
            effective("tsBuildInfoFile") !== undefined ||
            effective("listEmittedFiles") === true)
            return [];
        return ["--incremental", "true", "--tsBuildInfoFile", buildInfoFile];
    }
    WatchIncrementalArgs.select = select;
    /**
     * Remove an internally injected private build-info path from parsed emitted
     * files so verbose summaries never advertise session-private temp files.
     *
     * @evidence contracts/common.md#principled-implementation Only the exact resolved private build-info path is removed; user-owned emitted outputs remain intact.
     * @evidence contracts/common.md#clear-and-simple-design One linear filter normalizes both sides with `path.resolve` before comparison.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No suffix or directory heuristic drops user `.tsbuildinfo` outputs; only the injected file matches.
     * @evidence contracts/common.md#meaningful-documentation Native prose states why internal state paths are excluded from emitted listings.
     * @evidence contracts/portability.md#os-neutral-implementation `path.resolve` normalizes native separators and drive letters without hardcoding platform case rules.
     * @evidence contracts/performance.md#efficient-algorithms Single linear scan over `emittedFiles`, returning the original array when absent.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Filters one completed build's list without caching.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Allocates at most one filtered array transferred to the caller.
     */
    function filterEmittedFiles(emittedFiles, buildInfoFile) {
        if (buildInfoFile === undefined || emittedFiles.length === 0)
            return emittedFiles;
        const resolved = node_path_1.default.resolve(buildInfoFile);
        const filtered = emittedFiles.filter((file) => node_path_1.default.resolve(file) !== resolved);
        return filtered.length === emittedFiles.length ? emittedFiles : filtered;
    }
    WatchIncrementalArgs.filterEmittedFiles = filterEmittedFiles;
})(WatchIncrementalArgs || (exports.WatchIncrementalArgs = WatchIncrementalArgs = {}));
//# sourceMappingURL=WatchIncrementalArgs.js.map