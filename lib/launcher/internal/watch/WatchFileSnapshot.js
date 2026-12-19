"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WatchFileSnapshot = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_worker_threads_1 = require("node:worker_threads");
const workerModuleUrl_1 = require("../../../internal/workerModuleUrl");
/**
 * Capture compiler and project input fingerprints. Large compiler admissions
 * share the reads with up to three short-lived workers (#2118). The topology
 * retains synchronous ownership of registration and event reconciliation.
 *
 * @evidence contracts/common.md#principled-implementation Single-file comparisons and bulk admission use the same metadata and SHA-256 reader. Registration checks subsequent movement against those stamps.
 * @evidence contracts/common.md#clear-and-simple-design The namespace owns snapshot acquisition and representation. WatchTopology decides membership and reports changes.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No input depends on project size for its digest or identity. Size only selects reader concurrency.
 * @evidence contracts/common.md#meaningful-documentation The summary separates reading from watch registration. Each operation describes its result and lifetime.
 * @evidence contracts/portability.md#os-neutral-implementation Node descriptors and bigint metadata preserve native paths and file ownership. Worker startup failure leaves the caller responsible for all remaining reads.
 * @evidence contracts/performance.md#efficient-algorithms Point reads scale with bytes. Admission also visits each new key and copies paths to at most three helpers.
 * @evidence contracts/performance.md#reuse-equivalent-work Metadata and bytes come from one descriptor per successful read. Callers retain the stamp for later comparisons.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Each isolate keeps one reusable buffer. Descriptors close after reads. Helper threads and their message channels belong to one admission.
 */
var WatchFileSnapshot;
(function (WatchFileSnapshot) {
    /**
     * Missing files and missing parent directories have no baseline.
     *
     * @evidence contracts/common.md#principled-implementation Only ENOENT and ENOTDIR prove absence for these reads.
     * @evidence contracts/common.md#clear-and-simple-design Both the directory walk and the descriptor fallback classify native failures here.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Other errors still require observation or propagation.
     * @evidence contracts/common.md#meaningful-documentation The summary names both absence cases.
     * @evidence contracts/portability.md#os-neutral-implementation Node supplies the system error codes across platforms.
     * @evidence contracts/performance.md#efficient-algorithms Two code comparisons consume constant work.
     * @evidence contracts/performance.md#reuse-equivalent-work The caller supplies the caught error.
     * @evidence contracts/performance.md#bound-retention-and-release-resources No error is retained.
     */
    function vanished(error) {
        return (error instanceof Error &&
            "code" in error &&
            (error.code === "ENOENT" || error.code === "ENOTDIR"));
    }
    WatchFileSnapshot.vanished = vanished;
    /**
     * Return bigint metadata or undefined if the path cannot be read.
     *
     * @evidence contracts/common.md#principled-implementation A missing or inaccessible path yields undefined for the caller's comparison.
     * @evidence contracts/common.md#clear-and-simple-design A single metadata lookup supplies owner, size and times.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No platform or filename changes the lookup.
     * @evidence contracts/common.md#meaningful-documentation The return description covers unavailable metadata.
     * @evidence contracts/portability.md#os-neutral-implementation Node follows native path resolution and returns bigint fields.
     * @evidence contracts/performance.md#efficient-algorithms One synchronous lookup per call.
     * @evidence contracts/performance.md#reuse-equivalent-work A metadata probe avoids reading unchanged bytes on broad scans.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Node owns the stat operation and returns no open descriptor.
     */
    function stat(location) {
        try {
            return node_fs_1.default.statSync(location, { bigint: true, throwIfNoEntry: false });
        }
        catch {
            return undefined;
        }
    }
    WatchFileSnapshot.stat = stat;
    /**
     * Metadata, fingerprint, and physical-owner identities for a tracked file.
     *
     * Modification time and size avoid a read on an ordinary broad scan. A strong
     * event compares the fingerprint, so a timestamp collision cannot hide an
     * edit and a metadata-only notification does not create a build. Exact device
     * and inode values detect replacement even when Windows file IDs exceed the
     * safe integer range; they also identify a POSIX per-file watcher's owner.
     *
     * @evidence contracts/common.md#principled-implementation Absent stats clear every field. Numeric separators preserve the two integer pairs exactly.
     * @evidence contracts/common.md#clear-and-simple-design Strong and metadata comparisons consume the same representation.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The supplied fingerprint is kept only for a present entry.
     * @evidence contracts/common.md#meaningful-documentation The comment distinguishes strong checks from broad scans.
     * @evidence contracts/portability.md#os-neutral-implementation Bigint file identities preserve native precision.
     * @evidence contracts/performance.md#efficient-algorithms Formatting visits only the supplied integer fields.
     * @evidence contracts/performance.md#reuse-equivalent-work The caller supplies metadata and the digest without another read.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Only the returned strings survive.
     */
    function stamp(stats, fingerprint) {
        return stats === undefined
            ? { content: "", fingerprint: "", owner: "" }
            : {
                content: `${stats.mtimeNs}:${stats.size}`,
                fingerprint,
                owner: `${stats.dev}:${stats.ino}`,
            };
    }
    WatchFileSnapshot.stamp = stamp;
    /**
     * The later of a stat's modification and change times, in milliseconds with
     * the microseconds as a fraction, so a time keeps the granularity its
     * filesystem recorded it with.
     *
     * @evidence contracts/common.md#principled-implementation Take the later time before truncating nanoseconds to microseconds. Missing metadata has no timestamp.
     * @evidence contracts/common.md#clear-and-simple-design Membership and registration compare the same epoch value.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Access time cannot move the result.
     * @evidence contracts/common.md#meaningful-documentation The comment defines units and precision.
     * @evidence contracts/portability.md#os-neutral-implementation Node bigint timestamps share epoch units on supported filesystems.
     * @evidence contracts/performance.md#efficient-algorithms One comparison and two unit conversions.
     * @evidence contracts/performance.md#reuse-equivalent-work The supplied observation avoids another stat.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Only a number or undefined escapes.
     */
    function changedAt(stats) {
        if (stats === undefined)
            return undefined;
        const latest = stats.mtimeNs > stats.ctimeNs ? stats.mtimeNs : stats.ctimeNs;
        return Number(latest / 1000n) / 1_000;
    }
    WatchFileSnapshot.changedAt = changedAt;
    /**
     * Reusable synchronous read buffer shared by `read` so snapshotting thousands
     * of Program files allocates no per-file Buffer (#2113).
     */
    const WATCH_FILE_READ_BUFFER = Buffer.allocUnsafe(64 * 1024);
    /**
     * Read a file's bigint metadata and SHA-256 content digest through a single
     * open file descriptor, avoiding a redundant `statSync` open/close and
     * per-file buffer allocation (#2113).
     *
     * @evidence contracts/common.md#principled-implementation The descriptor binds metadata and the digest to one owner. Non-files and failed reads yield an empty digest. Unavailable stats remain undefined.
     * @evidence contracts/common.md#clear-and-simple-design Compiler and project readers share the descriptor and error policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The digest covers actual bytes up to the observed length or EOF.
     * @evidence contracts/common.md#meaningful-documentation The comment explains the single descriptor and buffer.
     * @evidence contracts/portability.md#os-neutral-implementation Node opens the native path. Directories rejected at open still receive a metadata probe.
     * @evidence contracts/performance.md#efficient-algorithms Streaming SHA-256 costs linear work in bytes read and at most one fallback stat.
     * @evidence contracts/performance.md#reuse-equivalent-work Each isolate reuses one synchronous buffer and hashes before the next read.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Finally closes the descriptor even after a failed read. Each isolate holds 64 KiB of scratch space.
     */
    function read(location) {
        try {
            const descriptor = node_fs_1.default.openSync(location, "r");
            try {
                const stats = node_fs_1.default.fstatSync(descriptor, { bigint: true });
                if (!stats.isFile())
                    return { fingerprint: "", stats };
                const hash = node_crypto_1.default.createHash("sha256");
                // Match readFileSync's snapshot length when stat reported a size.
                let remaining = Number(stats.size) || Infinity;
                while (remaining > 0) {
                    const size = node_fs_1.default.readSync(descriptor, WATCH_FILE_READ_BUFFER, 0, Math.min(remaining, WATCH_FILE_READ_BUFFER.length), null);
                    if (size === 0)
                        break;
                    hash.update(WATCH_FILE_READ_BUFFER.subarray(0, size));
                    remaining -= size;
                }
                return { fingerprint: hash.digest("hex"), stats };
            }
            finally {
                node_fs_1.default.closeSync(descriptor);
            }
        }
        catch (error) {
            if (vanished(error))
                return { fingerprint: "", stats: undefined };
            return { fingerprint: "", stats: stat(location) };
        }
    }
    WatchFileSnapshot.read = read;
    // Amortize a message over 128 reads. Keep at least eight batches per lane
    // to cover startup and path cloning. On 45,348 inputs four readers took
    // 4.80 s versus 17.75 s for one and 4.46 s for eight (#2118).
    const batchSize = 128;
    function batch(files, start) {
        const values = [];
        const end = Math.min(start + batchSize, files.length);
        for (let i = start; i < end; ++i) {
            const { stats, fingerprint } = read(files[i]);
            values.push({
                snapshot: stamp(stats, fingerprint),
                changedAt: changedAt(stats),
            });
        }
        return { start, values };
    }
    /**
     * Claim consecutive batches until the caller or another reader took the rest.
     *
     * @evidence contracts/common.md#principled-implementation Each atomic addition reserves one batch. The final batch ends at the file count.
     * @evidence contracts/common.md#clear-and-simple-design The helper only reads and replies. The owner handles missing replies.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts All readers use the same digest operation.
     * @evidence contracts/common.md#meaningful-documentation The comment states the claim and stop conditions.
     * @evidence contracts/portability.md#os-neutral-implementation Node worker ports carry structured values. The reader owns native paths.
     * @evidence contracts/performance.md#efficient-algorithms Linear in assigned bytes and paths plus one message per batch.
     * @evidence contracts/performance.md#reuse-equivalent-work The shared cursor partitions work without per-file messages.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The worker holds one batch at a time. Replies queue until the owner drains or closes the port.
     */
    function assist({ files, cursor, port }) {
        readBatches(files, cursor, (reply) => port.postMessage(reply));
    }
    WatchFileSnapshot.assist = assist;
    function readBatches(files, cursor, deliver) {
        for (;;) {
            const start = Atomics.add(cursor, 0, batchSize);
            if (start >= files.length)
                return;
            deliver(batch(files, start));
        }
    }
    /**
     * Seed only newly admitted keys. Collect change times for a reporting build
     * or first listing.
     *
     * @evidence contracts/common.md#principled-implementation Each read uses one descriptor for bytes and metadata. An atomic cursor assigns disjoint batches. The caller fills any missing reply before publishing, including a batch interrupted by worker failure.
     * @evidence contracts/common.md#clear-and-simple-design Only the topology installs snapshots. Workers receive file paths and return ordered values with the first index of each batch.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The concurrency policy applies to every large admission. Missing replies require actual reads.
     * @evidence contracts/common.md#meaningful-documentation The admission contract states which keys need stamps and when their change times matter. The batching policy records the concurrency measurements.
     * @evidence contracts/portability.md#os-neutral-implementation Node opens native paths without shell conversion. Bigint device and inode values retain Windows file IDs. The bootstrap uses workerModuleUrl and the caller can finish without workers.
     * @evidence contracts/performance.md#efficient-algorithms Linear in new paths and bytes plus at most one unfinished batch per helper. Helpers copy the path list and return compact stamps. The caller never waits for a helper to finish.
     * @evidence contracts/performance.md#reuse-equivalent-work Only missing baselines enter the batch. A completed batch supplies the content stamp, digest, owner and change time together.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Each lane closes one descriptor at a time and reuses a 64 KiB buffer. The caller closes its ports and requests worker termination in finally. Input and reply storage scale with the admission.
     */
    function seed(added, snapshots, changedAt) {
        if (added.length === 0)
            return;
        const files = added.map(([, file]) => file);
        const install = ({ start, values }) => {
            for (const value of values) {
                const key = added[start++][0];
                snapshots.set(key, value.snapshot);
                changedAt?.set(key, value.changedAt);
            }
        };
        const lanes = files.length < 16 * batchSize
            ? 1
            : Math.min(4, node_os_1.default.availableParallelism(), Math.floor(files.length / (8 * batchSize)));
        if (lanes < 2) {
            for (let start = 0; start < files.length; start += batchSize)
                install(batch(files, start));
            return;
        }
        const cursor = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
        const readers = [];
        try {
            for (let i = 1; i < lanes; ++i) {
                const { port1, port2 } = new node_worker_threads_1.MessageChannel();
                try {
                    const worker = new node_worker_threads_1.Worker((0, workerModuleUrl_1.workerModuleUrl)(node_path_1.default.join(__dirname, "watchSnapshotWorker" + node_path_1.default.extname(__filename))), {
                        workerData: { files, cursor, port: port2 },
                        transferList: [port2],
                    });
                    // The owner reads every unreturned batch below, even after an
                    // asynchronous bootstrap error or an interrupted read.
                    worker.on("error", () => { });
                    readers.push({ worker, port: port1 });
                }
                catch {
                    port1.close();
                    port2.close();
                    break;
                }
            }
            readBatches(files, cursor, install);
            for (const { port } of readers) {
                for (let reply = (0, node_worker_threads_1.receiveMessageOnPort)(port); reply; reply = (0, node_worker_threads_1.receiveMessageOnPort)(port))
                    install(reply.message);
            }
        }
        finally {
            for (const { worker, port } of readers) {
                port.close();
                void worker.terminate();
            }
        }
        // Replies install whole batches. Never wait for a worker whose thread
        // might already have exited without sending its last reply.
        for (let start = 0; start < files.length; start += batchSize)
            if (!snapshots.has(added[start][0]))
                install(batch(files, start));
    }
    WatchFileSnapshot.seed = seed;
})(WatchFileSnapshot || (exports.WatchFileSnapshot = WatchFileSnapshot = {}));
//# sourceMappingURL=WatchFileSnapshot.js.map