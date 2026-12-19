import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
/**
 * Persist completed private runtime emits as checksummed, atomically published
 * documents: a JSON record and, beside it, a raw bundle of the output bytes.
 * Readers copy admitted bytes into their own run directory as files or one lazy
 * runtime bundle, so collection cannot remove an executing emit. Input
 * discovery and producer-proof admission belong to the supplied owners.
 *
 * A stored result is proven in one of two ways. A producer that reports every
 * input observation it made lets the request name its document by everything
 * except the filesystem's state and prove it by replaying those observations,
 * so a hit observes no input to find it and keeps one document per build
 * configuration. Either name is further split by the environment variables the
 * build's plugins recorded reading: a build is stored and parked under the
 * values of exactly the variables it read, and the variable sets builds of a
 * name read are registered beside its documents, so every value keeps its own
 * build. Any other producer is named by a complete input snapshot, which is
 * then the proof.
 *
 * Storing a fresh build reads every output back and replays its proof, which
 * cost more than the build when it ran before the program started
 * (samchon/ttsc#1859). A caller that runs a program therefore takes the
 * publication and advances it while the program runs. When the program ends
 * first, the build is parked: its output directory moves into the store by one
 * rename, beside a job holding the result and what proving it needs. The next
 * request of the same build proves the parked build and, if it holds, moves its
 * outputs into its own run by another rename, without compiling or reading
 * them; a caller that cannot run a program publishes it in place instead. A
 * parked build is always newer than the stored record of the same request, so
 * it is tried first.
 *
 * @evidence contracts/common.md#principled-implementation Content-addressed snapshots select a checksummed JSON record of the proof and result, with its outputs beside it in the run bundle's own raw layout (RuntimeEmitBundle.archive) and bound to the record by its checksum. A parked build is the same result and outputs, moved whole, with the job the proof needs; adopting one proves it as a record is proven. SHA-256 consumes exact UTF-8 text and exact output bytes; native normalization rejects absolute, dot, parent and Windows drive-relative output coordinates. Relocation changes producer output coordinates and private-root stream text while retaining source paths.
 * @evidence contracts/common.md#clear-and-simple-design One operation coordinates lookup, proof, restore, adoption and publication, and one Publication hands the deferred part to its caller; RuntimeEmitBundle owns lazy byte representation, while input capture and producer validation remain separate callbacks.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Misses execute the original build exactly once; failed or absent proofs never manufacture successful output. Every transported output must be a normalized private descendant, without filename or consumer-name exceptions.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes persistent storage, run-owned copies and proof ownership; run states callback stability and failure behavior, and private helper comments identify byte, path and relocation domains.
 * @evidence contracts/portability.md#os-neutral-implementation Native paths, lstat, relative/join and rename own storage and containment, including Windows drive-relative rejection. Source coordinates remain unchanged; transported symlinks are refused rather than followed.
 * @evidence contracts/performance.md#efficient-algorithms Lookup hashes snapshot text, lists the identity's registered variable sets and probes one document per set, parses the found record and reads only the bundle's index. Runtime restoration copies the bundle as the run's own, verifies its bodies once and reserves each distinct output directory; ordinary SDK restoration writes each verified output. Parking and adoption are renames independent of output count. Publication scales with output bytes and entries, read eight at a time on the thread pool when deferred; relocation scans producer paths and streams.
 * @evidence contracts/performance.md#reuse-equivalent-work Equal snapshots reuse completed emits only after independent producer admission; a hit proves its inputs once, a publication brackets its build with a second proof, and an adopted parked build, proven by its adoption, is stored without a third. A restored run owns its copied bytes and rebased output ledger; an adopting run owns the moved outputs; one run at a time produces a request (RuntimeBuildAdmission) and the others wait once for its build to be stored or parked and reuse it, or build at once when it was not, publishers cannot expose partial documents, and only one adopter can take a parked build.
 * @evidence contracts/performance.md#bound-retention-and-release-resources A record and its bundle are each capped at 128 MiB, and both join the existing collected single-file cache population; a collected half makes the pair a miss. Each variable set an identity registered is one immutable file of variable names in the same population, touched by every hit it selects; collecting a set leaves its builds unreachable until a build of those values registers it again. Parked builds are discarded by the next request that cannot adopt them and otherwise age out with the collection policy. Snapshots and output buffers are invocation-owned; staging removal is attempted in finally and run owners release output. Cleanup or collector failures can retain files; helpers retain no handles or history.
 */
export declare namespace RuntimeBuildCache {
    /** A {@link run} request. */
    type RunRequest = {
        /** Collected single-file cache root, or undefined to bypass persistence. */
        directory?: string;
        /** Current project boundary for a system build store and its run. */
        canChange?: (directory: string) => boolean;
        /** Qualified run containing this build's isolated output. */
        runDir?: string;
        /** Empty private output directory owned by this build's caller. */
        emitDir: string;
        /** Source runtime consumers read run-owned bundled outputs lazily. */
        bundle?: boolean;
        /** Selected project, retained in actionable decision observations. */
        project?: string;
        /** Fresh complete input snapshot; undefined preserves ordinary execution. */
        capture: () => string | undefined;
        /**
         * Everything that selects the build except the state of the filesystem, or
         * undefined to use `capture`. With it a stored result is found without
         * observing any input and proven by `replay`.
         */
        identity?: () => string | undefined;
        /**
         * Replay the stored result's own input observations against the disk:
         * undefined when every one holds, otherwise the path that moved, or an
         * empty string when the result carries no replayable observations.
         */
        replay?: (result: TtscBuildResult, emitDir: string, first?: readonly string[]) => string | undefined;
        /** Producer-specific proof, with its original private output root. */
        admit: (result: TtscBuildResult, emitDir: string) => boolean;
        /** Original build operation, including its diagnostic policy. */
        build: () => TtscBuildResult;
        /**
         * Complete a fresh result with the observations its proof needs, at
         * publication; the result returned to the caller does not carry them.
         */
        record?: (result: TtscBuildResult) => TtscBuildResult;
        /** `record` in bounded steps, for a publication run while a program runs. */
        recordSteps?: (result: TtscBuildResult) => Generator<void, TtscBuildResult>;
        /** `replay` in bounded steps, for the same purpose. */
        replaySteps?: (result: TtscBuildResult, emitDir: string, first?: readonly string[]) => Generator<void, string | undefined>;
        /**
         * Take a fresh build's publication instead of running it before return. The
         * caller advances it while the program executes and parks what is left when
         * the program ends first.
         */
        defer?: (publication: Publication) => void;
        /** Owned run directory whose launcher parks this process's builds. */
        parkIn?: string;
        /**
         * Told when a fresh build is left in `parkIn` for its run owner to park.
         * Its proof runs later, against the stamps its compile was taken under, so
         * the caller must not touch what the build read until then.
         */
        onParkRequest?: () => void;
        /** What publishing a parked build needs from this request, serializable. */
        parked?: () => unknown;
        /** `record` for a parked build, from the state `parked` returned. */
        recordParked?: (result: TtscBuildResult, state: unknown) => TtscBuildResult;
        /**
         * The value a variable has in the environment the build's processes run
         * under. A plugin's recorded reads of such variables select the document,
         * so each value keeps its own build (samchon/ttsc#1870).
         */
        environmentValue?: (name: string) => string | undefined;
    };
    /**
     * Reuse a proven private emit, or invoke the original producer once. Capture
     * returns a deterministic complete input snapshot, or undefined to decline
     * caching. With an identity and a replay, the snapshot is not captured: the
     * identity names the request and the replay proves the stored result, and
     * only a result carrying replayable observations is published under it.
     * Either name holds one document per value of the environment variables a
     * build recorded reading, read through `environmentValue`. Admission must
     * validate the producer's extra input observations; the second argument is
     * the output root that producer actually used. Cache IO or cache-admission
     * failure costs reuse only. Errors thrown by the original build retain their
     * normal failure policy. With `defer`, a fresh or adopted build returns
     * before it is stored and the caller owns its publication. With `parkIn`, the
     * run owner receives the park request through the private run directory,
     * before any adoption takes a build from the store.
     *
     * A miss is produced by one run at a time. The producer holds the request's
     * admission from the miss until its build is stored or parked: inline, when
     * its publication settles, or when it parks. A run that misses meanwhile
     * waits and looks again, once: when it misses again, because the build failed
     * or was not stored, it builds at once without waiting for another producer.
     * A `parkIn` build, whose launcher parks it only when the program ends,
     * publishes at once when a run is waiting for it. A run that adopts a parked
     * build holds the admission, when free, until it is stored or parked again.
     *
     * @evidence contracts/common.md#principled-implementation Lookup proves the stored result once, by an equal input snapshot or by replaying the observations it carries, and publication brackets its build with a second proof, preserving the actual producer result and require explicit extra-input admission; files or a run-owned checksummed bundle are established before the result is rebased.
     * @evidence contracts/common.md#clear-and-simple-design Snapshot, proof and build callbacks expose their independent responsibilities while the operation alone owns storage and restore cleanup.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Only successful complete emits are published; malformed, oversized, damaged or unproved documents fall through to the caller's real producer without changing compiler selection.
     * @evidence contracts/common.md#meaningful-documentation Native prose states complete-snapshot meaning, producer-root coordinates, callback error policy and recoverable cache IO.
     * @evidence contracts/portability.md#os-neutral-implementation Native lstat refuses aliases, path.relative checks containment and native mkdir/write/rename preserve byte payloads and host path semantics.
     * @evidence contracts/performance.md#efficient-algorithms Snapshot owners govern input work; a hit parses the record and the bundle's index, copies the bundle once and hashes its bodies once, with no text encoding of output bytes. Runtime hits place one bundle plus distinct directories instead of all output files; publication walks private fresh output and writes it once.
     * @evidence contracts/performance.md#reuse-equivalent-work A format-and-snapshot digest, or a format-and-identity digest for a replayed proof, names the request, and each variable set its builds registered, with the current values, names one candidate document; checksum, output grammar, producer admission and, where used, the replay of the result's own observations are independent reuse gates, and a restore reads no input that a second capture could protect. A miss calls build once; a run that missed while another produced the request waits for that build and looks again instead, and builds only when it still misses, then without waiting a second time.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Call-local output buffers and the written document are bounded by the 128 MiB admission ceiling; partial restores are unlinked and staging removal is attempted in finally. Collector failures can retain files under the existing cache policy.
     */
    export function run(props: RunRequest): TtscBuildResult;
    /**
     * A fresh build's publication, handed to a caller that runs the program first
     * (`run`'s `defer`).
     *
     * @evidence contracts/common.md#principled-implementation Steps run the same proof, read and write as an inline publication; parking keeps the unrecorded result, its outputs and the proof state for a later request instead of dropping the work.
     * @evidence contracts/common.md#clear-and-simple-design Two operations: advance one bounded step, or set the rest aside.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A step never publishes before the build's proof holds, and parking never claims a record.
     * @evidence contracts/common.md#meaningful-documentation Members state when to call them and what they do with the outputs.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The interface performs no native operation.
     * @evidenceExclude contracts/performance.md#efficient-algorithms The interface runs no algorithm; run states the steps.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The interface grants no reuse.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The caller owns the publication until it finishes or parks, and must do one or the other before its output directory goes.
     */
    export interface Publication {
        /**
         * Run one bounded step: true once the publication finished, with or without
         * a record; false to be called again; or a promise of reads on the thread
         * pool to await before calling again.
         *
         * @evidence contracts/common.md#principled-implementation A step runs the next bounded part of the same proof, read and write an inline publication runs; true means a record was written or refused.
         * @evidence contracts/common.md#clear-and-simple-design Three results tell the caller whether to stop, call again or await reads first.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts A failing step reports the refusal and finishes; it never writes a partial record.
         * @evidence contracts/common.md#meaningful-documentation The prose states each result's meaning.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The signature performs no native operation; run's publication does.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature runs no algorithm; run states the step sizes.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signature grants no reuse.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The publication's owner holds it; run states what a step retains.
         */
        step(): boolean | Promise<void>;
        /**
         * Move the unfinished publication's outputs into the store by one rename,
         * with what publishing them still needs. Call after the program ended and
         * before the output directory is removed; a finished publication ignores
         * it.
         *
         * @evidence contracts/common.md#principled-implementation Parking is request followed by park, so the two paths move outputs the same way.
         * @evidence contracts/common.md#clear-and-simple-design One call for a caller that owns the outputs itself.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed move reports the refusal; the outputs then go with their run.
         * @evidence contracts/common.md#meaningful-documentation The prose states when to call it.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The signature performs no native operation; park does.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature runs no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signature grants no reuse.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The parked build's lifetime is the store's.
         */
        park(): void;
        /**
         * What {@link park} would do, for a process that cannot move the outputs
         * itself because others of its run may still read them; the run's owner
         * performs it with {@link park} once none does. Undefined once the
         * publication finished; either call ends it.
         *
         * @evidence contracts/common.md#principled-implementation The request carries exactly what park writes and moves, so performing it later in another process parks the same build.
         * @evidence contracts/common.md#clear-and-simple-design One serializable value separates deciding to park from moving the outputs.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts A finished publication returns nothing, so a stored build is never parked as well.
         * @evidence contracts/common.md#meaningful-documentation The prose states the cross-process use and the end of the publication.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The signature performs no native operation.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature runs no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signature grants no reuse.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The request is a value the caller writes or performs.
         */
        request(): ParkRequest | undefined;
    }
    /**
     * One parked build to move into the store: the output directory, the
     * directory it becomes part of, and the job that publishing it needs.
     *
     * @evidence contracts/common.md#principled-implementation Plain JSON fields, so a request crosses processes as a file.
     * @evidence contracts/common.md#clear-and-simple-design The plan names the move and its job, with optional native identities for retiring earlier parked builds after a guarded replacement.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The job is opaque here; only the store reads it back.
     * @evidence contracts/common.md#meaningful-documentation Members state their role.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation A data shape performs no native operation.
     * @evidenceExclude contracts/performance.md#efficient-algorithms A data shape runs no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A data shape grants no reuse.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources A data shape holds no resource.
     */
    export interface ParkRequest {
        /** The build's output directory, moved whole. */
        outputs: string;
        /** The parked build's directory in the store. */
        parked: string;
        /**
         * Fresh system replacement and the previously observed candidates it may
         * retire.
         */
        replacement?: {
            outputIdentity: string;
            prior: readonly {
                directory: string;
                identity: string;
            }[];
        };
        /**
         * An adopted parked directory carried in the run, holding its job; it moves
         * back whole. Undefined for a fresh build.
         */
        carried?: string;
        /** Native ownership and exact variant of an interrupted launcher adoption. */
        launcherAdoption?: {
            key: string;
            carriedIdentity: string;
            outputIdentity: string;
        };
        /**
         * What publishing the parked build needs, written beside the outputs, or
         * undefined to keep the carried directory's job.
         */
        job?: unknown;
    }
    /**
     * Create the store directory a build writes into, which no build may have
     * created yet: the publications and the pretrace markers both live there. A
     * system cache's run guard must admit it first, and a link in its place
     * refuses it.
     *
     * @param directory The build's selected persistent store.
     * @param canChange Current project and path ownership for a system cache.
     * @returns `"ready"`, or why the directory cannot be written.
     * @evidence contracts/common.md#principled-implementation The guard is consulted before the directory is created, and the created directory's own entry is checked for a link.
     * @evidence contracts/common.md#clear-and-simple-design Publication and the pretrace marker share one preparation rule.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A refused or aliased directory is reported to the caller rather than written through.
     * @evidence contracts/common.md#meaningful-documentation The prose names both writers, the guard and the link refusal.
     * @evidence contracts/portability.md#os-neutral-implementation Native recursive mkdir and lstat, which reports a Windows junction as a link.
     * @evidence contracts/performance.md#efficient-algorithms One guard call, one recursive mkdir and one lstat.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The store can change between builds.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    export function prepareDirectory(directory: string, canChange?: (directory: string) => boolean): "ready" | "refused" | "aliased";
    /**
     * Leave the marker that sends the next build of one identity to trace its
     * resolution before compiling, because an input of this build lies on a
     * device no clock reference covers. A location that refuses the marker is
     * reported through the cache explanation.
     *
     * @param marker The marker path inside the build's store.
     * @param canChange Current project and path ownership for a system cache.
     * @param project The selected project configuration, for the explanation.
     * @evidence contracts/common.md#principled-implementation The store is prepared under the same guard publication uses, and an exclusive create never writes through an existing entry.
     * @evidence contracts/common.md#clear-and-simple-design One writer serves every unreferenced trace proof.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A refused, aliased or failing location is reported, never silently lost.
     * @evidence contracts/common.md#meaningful-documentation The prose states why the marker exists and how a refusal surfaces.
     * @evidence contracts/portability.md#os-neutral-implementation Native exclusive create; an existing marker is the same outcome as a new one.
     * @evidence contracts/performance.md#efficient-algorithms One directory preparation and one empty-file create.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A marker is an effect.
     * @evidence contracts/performance.md#bound-retention-and-release-resources An empty file per identity persists in the store alongside its publications.
     */
    export function markPretrace(marker: string, canChange: ((directory: string) => boolean) | undefined, project: string): void;
    /**
     * Perform every park request the processes of a run left in it. The run's
     * owner calls this once no process of the run remains, before the run's
     * directory goes.
     *
     * @param runDir The run's directory.
     * @param store The run's qualified persistent build store.
     * @param canChange Current project and path ownership for a system cache.
     * @evidence contracts/common.md#principled-implementation A system request may move this run's dependency generation or recover a launcher fs carry whose native identities and environment variant match the saved adoption.
     * @evidence contracts/common.md#clear-and-simple-design One listing and one park per request.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A malformed request is skipped; its outputs go with the run.
     * @evidence contracts/common.md#meaningful-documentation The prose states when to call it.
     * @evidence contracts/portability.md#os-neutral-implementation Native readdir and read.
     * @evidence contracts/performance.md#efficient-algorithms One small JSON read and one park per request.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Parking is an effect.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    export function parkRequested(runDir: string, store?: string, canChange?: (directory: string) => boolean): void;
    /**
     * Perform a park request. A fresh build moves its outputs beside its job. An
     * adopted build already carries a job and moves back to the store whole. A
     * failed move of a fresh build removes its partial parked directory.
     *
     * @param request A request from {@link Publication.request}.
     * @param runDir The build's owning run for a system cache.
     * @param store The build's selected persistent store.
     * @param canChange Current project and path ownership for a system cache.
     * @param recorded Whether the request came from a process's saved plan.
     * @returns Whether the build was parked.
     * @evidence contracts/common.md#principled-implementation Fresh parking writes the job before moving the outputs. Earlier system candidates may retire only once that exact replacement occupies the target and both jobs prove the same environment variant. Replay can confirm an already-committed move. Adoption recovery returns the carried directory whole.
     * @evidence contracts/common.md#clear-and-simple-design One function serves the launcher's own publication and requests left by its program's processes.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed move reports false. Managed rollback only attempts removal of a still-qualified directory created by this call. A refused or failed rollback can leave the partial directory for collection.
     * @evidence contracts/common.md#meaningful-documentation The prose states the order and the failure effect.
     * @evidence contracts/portability.md#os-neutral-implementation Native mkdir, write and rename within the cache root's volume.
     * @evidence contracts/performance.md#efficient-algorithms The publication uses a job write and bounded moves. Guarded pruning visits only the captured candidates and scans their current owned trees before mutation.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Parking is an effect.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The parked directory lives in the store until a request adopts or discards it, or collection removes it.
     */
    export function park(request: ParkRequest, runDir?: string, store?: string, canChange?: (directory: string) => boolean, recorded?: boolean): boolean;
    export {};
}
