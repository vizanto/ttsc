"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.touchPluginCacheEntryInUse = touchPluginCacheEntryInUse;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const SourceBuildCacheLayout_1 = require("./SourceBuildCacheLayout");
/**
 * Mark the plugin cache entry holding `binary` as used now, when the binary
 * lives in one.
 *
 * The cache's collector considers recent use when selecting its protected byte
 * cohort; freshness is not an unconditional pin. A build or cache hit records a
 * use. A long-lived consumer, such as a `ttsc --watch` session reusing its
 * resident check plugins, runs the binary again and again without either, so
 * its entry aged out and could be removed while the session still needed it to
 * respawn a sidecar. The consumer records each cycle's use here instead. This
 * improves its recency priority but does not give it ownership of a permanently
 * retained binary. A binary outside the cache, whose directory carries no
 * last-use record, is left alone.
 *
 * @param binary The plugin executable being used.
 * @evidence contracts/common.md#principled-implementation An observed regular last-use marker selects the cache convention for refresh, rather than authenticating the binary or its producer. Atomic entry replacement avoids modifying an aliased marker inode; sequential checks do not pin the containing pathname.
 * @evidence contracts/common.md#clear-and-simple-design The binary's containing entry is projected directly, with a marker-presence gate before publication.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The marker is authored cache provenance, not a filename exception for a particular plugin or consumer.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains resident-use refresh, the absent-marker boundary and tolerated refresh failures.
 * @evidence contracts/portability.md#os-neutral-implementation Native dirname/join and metadata replacement handle platform paths; locked or missing files remain a tolerated refresh failure.
 * @evidence contracts/performance.md#efficient-algorithms Containing-path construction, marker stat and atomic timestamp replacement use a fixed operation count without reading binary bytes; costs still include native path resolution and timestamp/pending-name text.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This helper does not validate the resident binary's build inputs or coordinate its production.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources Refresh changes recency priority, not reader ownership or a storage bound. The collector owns eviction attempts and retained history; refresh failures are swallowed and atomic writer cleanup is best-effort. This operation retains no worker or handle.
 */
function touchPluginCacheEntryInUse(binary) {
    const record = node_path_1.default.join(node_path_1.default.dirname(binary), SourceBuildCacheLayout_1.SourceBuildCacheLayout.CACHE_LAST_USED_FILE);
    try {
        if (!node_fs_1.default.statSync(record).isFile())
            return;
        SourceBuildCacheLayout_1.SourceBuildCacheLayout.replaceCacheMetadataFile(record, `${Date.now()}\n`);
    }
    catch {
        // Not a cache entry, or the record cannot be written: the use goes
        // unrecorded, and a removed binary is rebuilt at the next resolution.
    }
}
//# sourceMappingURL=touchPluginCacheEntryInUse.js.map