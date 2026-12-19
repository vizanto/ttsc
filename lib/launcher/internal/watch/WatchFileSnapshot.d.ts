import fs from "node:fs";
import { type MessagePort } from "node:worker_threads";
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
export declare namespace WatchFileSnapshot {
    /**
     * Byte digest, modification stamp and physical file identity.
     *
     * @evidence contracts/common.md#principled-implementation Content holds modification time and size. Owner holds device and inode. Missing metadata yields three empty fields.
     * @evidence contracts/common.md#clear-and-simple-design Separate fields distinguish metadata, bytes and replacement.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts All fields derive from the observed file.
     * @evidence contracts/common.md#meaningful-documentation The stamp documents missing files and the three comparisons.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The value contains strings only.
     * @evidence contracts/performance.md#efficient-algorithms The stamp stores two integer pairs and one fixed length digest or empty strings.
     * @evidence contracts/performance.md#reuse-equivalent-work The topology retains one stamp per tracked key until removal.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The stamp owns no handle.
     */
    type Stamp = {
        content: string;
        fingerprint: string;
        owner: string;
    };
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
    function vanished(error: unknown): boolean;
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
    function stat(location: string): fs.BigIntStats | undefined;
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
    function stamp(stats: fs.BigIntStats | undefined, fingerprint: string): Stamp;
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
    function changedAt(stats: fs.BigIntStats | undefined): number | undefined;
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
    function read(location: string): {
        fingerprint: string;
        stats: fs.BigIntStats | undefined;
    };
    /**
     * Paths in admission order, shared batch cursor and private reply port.
     *
     * @evidence contracts/common.md#principled-implementation The shared cursor gives each claim a disjoint range of indices in the same path order.
     * @evidence contracts/common.md#clear-and-simple-design The port carries completed batches back to the sole owner.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Every helper receives the actual admission paths.
     * @evidence contracts/common.md#meaningful-documentation The comment describes shared and private state.
     * @evidence contracts/portability.md#os-neutral-implementation Node clones path strings and transfers the port without shell parsing.
     * @evidence contracts/performance.md#efficient-algorithms Each worker receives a linear copy of paths and one shared integer.
     * @evidence contracts/performance.md#reuse-equivalent-work All helpers share the caller's cursor.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The owner closes its endpoint and terminates the helper on return.
     */
    type Work = {
        files: string[];
        cursor: Int32Array;
        port: MessagePort;
    };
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
    function assist({ files, cursor, port }: Work): void;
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
    function seed(added: readonly [string, string][], snapshots: Map<string, Stamp>, changedAt?: Map<string, number | undefined>): void;
}
