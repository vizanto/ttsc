"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RuntimeInputContents = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const E2ETrace_1 = require("../../../internal/E2ETrace");
const PluginContentIdentities_1 = require("../../../plugin/internal/source/PluginContentIdentities");
const SourceBuildCacheLayout_1 = require("../../../plugin/internal/source/SourceBuildCacheLayout");
const recordCacheFileUse_1 = require("../../../plugin/internal/source/recordCacheFileUse");
/**
 * Witness the content of a compiler-selected input population, reusing each
 * file's recorded hash while that file's own native metadata still proves it.
 * Selection remains compiler-owned and is repeated by the caller; this record
 * never decides source membership or resolution.
 *
 * WARNING (samchon/ttsc#1852): the proof is kept per file, never per
 * population. One aggregate record over the whole selected vector was discarded
 * by any single change in it, so editing one source, adding one file, or a tool
 * moving one manifest's change stamp made every capture read and hash every
 * selected file again, in every project that reached it. A capture also asked
 * the filesystem for each file's physical path twice. Both made a full cache
 * hit cost more than the compile it replaced.
 *
 * @evidence contracts/common.md#principled-implementation A row pairs one file's content hash with its physical path and its device, inode, mode, size, modification and change stamps, written only around an actual byte read whose metadata held still. It stands only while all of them still match and both stamps precede the store's same-device reference; current absence is observed separately.
 * @evidence contracts/common.md#clear-and-simple-design One record per subject holds every row, so a population costs one record read, and each file is judged alone, so a change costs that file's bytes.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unavailable, unseparable or moved observations read real content, a file that moves during its read fails the capture, and compiler selection is never inferred from recorded paths.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes content reuse from source selection, states the regression this shape prevents and the metadata authority and fallback.
 * @evidence contracts/portability.md#os-neutral-implementation Native lstat, realpath and bigint metadata retain physical targets and device-specific stamp authority, without platform case guesses.
 * @evidence contracts/performance.md#efficient-algorithms A capture reads one record and performs one native metadata request per selected path plus one physical resolution per distinct directory; it reads the bytes only of files whose row no longer holds.
 * @evidence contracts/performance.md#reuse-equivalent-work Captures in any process share a file's hash while that file's separable metadata and physical path equal the row's; an edit, replacement, retarget or fresh stamp withdraws that row alone.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The collected identity store owns one record per subject, rewritten to the rows of the latest population only when a row changed; a session's maps live until it closes, and no handle is retained.
 */
var RuntimeInputContents;
(function (RuntimeInputContents) {
    /**
     * Begin one capture for `subject`, the selected project's config path, which
     * only names the record. Without a store every path is read.
     *
     * A path is witnessed from one `lstat`. An entry that is not a link takes its
     * physical path from its directory's, resolved once per directory for the
     * session; a link is resolved itself and judged by its target's metadata.
     * Only `ENOENT` and `ENOTDIR` witness absence; any other failure, an entry
     * that is neither a regular file nor a link to one, and a file whose metadata
     * or physical path moved around its read fail the capture, so the caller
     * builds instead of trusting a torn observation.
     *
     * @param subject Absolute config path naming the record.
     * @param store The run's opened identity store, if any.
     * @param codec How a file's bytes become its hash, with a name that keeps its
     *   record apart: raw bytes by default, or a consumer's own decoding, such as
     *   the text a compiler read.
     * @param stamped Require every existing input's stamps to end before the
     *   store's clock reference, throwing {@link UnsettledInput} otherwise. A
     *   caller that witnesses, after a compile, the files that compile read opens
     *   its store before the compile and sets this, so every hash it gets is of
     *   the bytes the compiler read. A map supplies the clock references of a
     *   store opened before an earlier compile instead, for a compile whose
     *   witnesses are taken by a later process.
     * @evidence contracts/common.md#principled-implementation A non-link entry's physical path is its directory's physical path plus its own name, so one resolution per directory states what a resolution per file stated; link entries keep their own resolution. A read is bracketed by equal metadata and physical observations, and a row is recorded only when both were separable.
     * @evidence contracts/common.md#clear-and-simple-design Record reading, per-path witnessing and publication are the session's three steps; the identity store keeps location, version and collection.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing, foreign or malformed records and rows mean a real read, never an empty or guessed hash; a non-missing native error never becomes absence.
     * @evidence contracts/common.md#meaningful-documentation The prose states the witness method per entry kind, the absence rule and each failure effect.
     * @evidence contracts/portability.md#os-neutral-implementation Native lstat identifies links, including Windows junctions; realpath.native resolves directories and links, and device references stay per native device.
     * @evidence contracts/performance.md#efficient-algorithms N selected paths cost N metadata requests and D directory resolutions for D distinct directories, one record parse, and B bytes only for the files whose row does not hold. The record is serialized once, only when a row changed.
     * @evidence contracts/performance.md#reuse-equivalent-work A row is reused across captures and processes under equal physical path and separable signature; rows are independent, so one file's change leaves every other row valid.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Directory and row maps are session-local; the published record keeps only this population's rows, and synchronous reads retain no handle.
     */
    function open(subject, store, codec = RAW, stamped = false) {
        const location = store === undefined
            ? undefined
            : PluginContentIdentities_1.PluginContentIdentities.recordLocation(store, `${KIND}:${codec.name}`, subject);
        const known = store === undefined || location === undefined
            ? new Map()
            : readRecord(location, store.version, subject);
        const directories = new Map();
        const observed = new Map();
        const current = new Map();
        let contentReads = 0;
        let changed = false;
        let reused = false;
        const directory = (location) => {
            let physical = directories.get(location);
            if (physical === undefined) {
                physical = node_fs_1.default.realpathSync.native(location);
                directories.set(location, physical);
            }
            return physical;
        };
        /** One metadata reading of `file`: its physical path and target metadata. */
        const stat = (file) => {
            try {
                const entry = node_fs_1.default.lstatSync(file, { bigint: true });
                if (entry.isSymbolicLink())
                    return {
                        physical: node_fs_1.default.realpathSync.native(file),
                        stats: node_fs_1.default.statSync(file, { bigint: true }),
                    };
                return {
                    physical: node_path_1.default.join(directory(node_path_1.default.dirname(file)), node_path_1.default.basename(file)),
                    stats: entry,
                };
            }
            catch (error) {
                if (!missing(error))
                    throw error;
                return null;
            }
        };
        const witness = (file) => {
            const before = stat(file);
            if (before === null)
                return [file, null, null];
            const state = signature(before.stats, store);
            if (stamped !== false) {
                const references = stamped === true ? (store?.references ?? NO_REFERENCES) : stamped;
                if (!references.has(before.stats.dev))
                    throw new UnsettledInput(`No clock reference for the device of ${file}`, true);
                if (!PluginContentIdentities_1.PluginContentIdentities.separable(references, before.stats, true))
                    throw new UnsettledInput(`Input moved after the reference: ${file}`, false);
            }
            const row = known.get(file);
            if (state.separable &&
                row !== undefined &&
                row[0] === before.physical &&
                row[1] === state.signature) {
                reused = true;
                current.set(file, row);
                return [file, before.physical, row[2]];
            }
            const hash = codec.digest(node_fs_1.default.readFileSync(file));
            contentReads++;
            const after = stat(file);
            const settled = after === null ? undefined : signature(after.stats, store);
            if (after === null ||
                settled === undefined ||
                after.physical !== before.physical ||
                settled.signature !== state.signature)
                throw new Error("Compiler input changed during observation.");
            if (state.separable && settled.separable) {
                current.set(file, [before.physical, state.signature, hash]);
                changed = true;
            }
            return [file, before.physical, hash];
        };
        return {
            settleDirectory: (location) => {
                if (stamped === false)
                    return;
                let stats;
                try {
                    stats = node_fs_1.default.statSync(location, { bigint: true });
                }
                catch (error) {
                    if (missing(error))
                        return;
                    throw error;
                }
                const references = stamped === true ? (store?.references ?? NO_REFERENCES) : stamped;
                if (!references.has(stats.dev))
                    throw new UnsettledInput(`No clock reference for the device of ${location}`, true);
                if (!PluginContentIdentities_1.PluginContentIdentities.separable(references, stats, true))
                    throw new UnsettledInput(`Directory moved after the reference: ${location}`, false);
            },
            observe: (inputs) => inputs.map((file) => {
                let row = observed.get(file);
                if (row === undefined) {
                    row = witness(file);
                    observed.set(file, row);
                }
                return row;
            }),
            close: (complete = false) => {
                if (location !== undefined && store !== undefined) {
                    // A session that witnessed its whole population replaces the record:
                    // a recorded path the population no longer selects, or no longer
                    // proves, leaves it. A partial one, such as a replay that stopped at
                    // the first moved input, keeps every row it did not witness; replacing
                    // the record with the few rows a failed proof reached made the next
                    // capture read every file again (samchon/ttsc#1859).
                    const rows = complete ? current : new Map([...known, ...current]);
                    if (changed || (complete && current.size !== known.size))
                        try {
                            node_fs_1.default.mkdirSync(node_path_1.default.dirname(location), { recursive: true });
                            SourceBuildCacheLayout_1.SourceBuildCacheLayout.replaceCacheMetadataFile(location, JSON.stringify({
                                format: FORMAT,
                                version: store.version,
                                subject,
                                rows: Object.fromEntries(rows),
                            }));
                        }
                        catch {
                            // A record is an optimization; the witnesses just read stand.
                        }
                    else if (reused)
                        (0, recordCacheFileUse_1.recordCacheFileUse)(location);
                }
                E2ETrace_1.E2ETrace.capabilityResolution("runtime-input-content", {
                    project: subject,
                    inputs: observed.size,
                    contentReads,
                });
            },
        };
    }
    RuntimeInputContents.open = open;
    /**
     * A settled session met an input whose stamps do not end before the store's
     * clock reference: it changed after the reference was minted, or it lives on
     * a device the store has no reference for, so its current bytes cannot be
     * shown to be the bytes read before the reference.
     *
     * @evidence contracts/common.md#principled-implementation A distinct error class lets the caller tell an unprovable ordering apart from an unreadable input.
     * @evidence contracts/common.md#clear-and-simple-design One subclass carries the refusal.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The refusal is thrown, never turned into a guessed row.
     * @evidence contracts/common.md#meaningful-documentation The prose states both causes.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation An error type touches no native boundary.
     * @evidenceExclude contracts/performance.md#efficient-algorithms An error type runs no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work An error type grants no reuse.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources An error type holds no resource.
     */
    class UnsettledInput extends Error {
        unreferenced;
        /**
         * @param message What could not be shown.
         * @param unreferenced Whether the input's device has no reference at all,
         *   which every later compile meets again, rather than a stamp that moved.
         */
        constructor(message, unreferenced) {
            super(message);
            this.unreferenced = unreferenced;
        }
    }
    RuntimeInputContents.UnsettledInput = UnsettledInput;
    /**
     * Witness one complete population in a single batch and publish its record.
     *
     * @param inputs Selected paths, in the order the rows are returned.
     * @param subject Absolute config path naming the record.
     * @param store The run's opened identity store, if any.
     * @evidence contracts/common.md#principled-implementation One session witnesses the whole vector and closes, so the rows and the published record describe the same observations.
     * @evidence contracts/common.md#clear-and-simple-design A caller with one batch needs no session handling.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed witness propagates and publishes nothing.
     * @evidence contracts/common.md#meaningful-documentation The prose states the single-batch scope and publication.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Native observation belongs to open.
     * @evidenceExclude contracts/performance.md#efficient-algorithms The work is open's.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Reuse is decided per row by open.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The session is dropped on return.
     */
    function capture(inputs, subject, store) {
        const session = open(subject, store);
        const rows = session.observe(inputs);
        session.close(true);
        return rows;
    }
    RuntimeInputContents.capture = capture;
    /** SHA-256 of the exact bytes. */
    const RAW = {
        name: "raw",
        digest: (bytes) => node_crypto_1.default.createHash("sha256").update(bytes).digest("hex"),
    };
    /** Record family in the identity store; one record per subject. */
    const KIND = "runtime-input-content-v3";
    /** Record shape tag; move it when a row's meaning changes. */
    const FORMAT = "ttsc-runtime-input-content-v3";
    /** The metadata signature of a regular file, and whether it is separable. */
    function signature(stats, store) {
        const observation = PluginContentIdentities_1.PluginContentIdentities.statObservation(store?.references ?? NO_REFERENCES, stats, true);
        if (observation === undefined)
            throw new Error("Observed compiler input is not a regular file.");
        return observation;
    }
    const NO_REFERENCES = new Map();
    /** Rows of this subject's record; none when it is absent, foreign or torn. */
    function readRecord(location, version, subject) {
        const rows = new Map();
        try {
            const value = JSON.parse(node_fs_1.default.readFileSync(location, "utf8"));
            if (value.format !== FORMAT ||
                value.version !== version ||
                value.subject !== subject ||
                typeof value.rows !== "object" ||
                value.rows === null)
                return rows;
            for (const [file, row] of Object.entries(value.rows))
                if (Array.isArray(row) &&
                    row.length === 3 &&
                    typeof row[0] === "string" &&
                    typeof row[1] === "string" &&
                    typeof row[2] === "string" &&
                    /^[a-f0-9]{64}$/.test(row[2]))
                    rows.set(file, row);
        }
        catch {
            rows.clear();
        }
        return rows;
    }
    /** Only native absent-path errors authorize a missing input witness. */
    function missing(error) {
        return (error?.code === "ENOENT" ||
            error?.code === "ENOTDIR");
    }
})(RuntimeInputContents || (exports.RuntimeInputContents = RuntimeInputContents = {}));
//# sourceMappingURL=RuntimeInputContents.js.map