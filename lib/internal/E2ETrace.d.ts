import type { ChildProcess, SpawnSyncOptions, SpawnSyncReturns } from "node:child_process";
/**
 * Private opt-in observations of maintained process primitives and separately
 * classified runtime source preparation inputs, watch-shutdown phases and
 * computed capability cache gates.
 *
 * TTSC_E2E_TRACE selects coordinator-owned scratch. Each writer owns one JSONL
 * and its raw returned-buffer payloads. Returned strings are recorded as text,
 * without claiming their encoding reconstructs original process bytes. Missing
 * or invalid evidence is a measurement failure, never permission to change a
 * product result. Times are call bounds; a synchronous return does not reveal
 * an exact OS start time or descendant close. No trace output is written to
 * product streams.
 *
 * @evidence contracts/common.md#principled-implementation Actual primitive call bounds and returned PID/status/signal/error/output remain separate from source-preparation inputs and caller-observed shutdown phases; failed admission or sink writes do not synthesize success or replace product results.
 * @evidence contracts/common.md#clear-and-simple-design A private token connects one attempt and returned result; per-process writer state owns serialization, payload budget and append-close IO.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The helper neither patches child_process nor infers launches from wrapper call counts; no tests/utils or public product API is introduced.
 * @evidence contracts/common.md#meaningful-documentation Native prose separates observation from lifecycle ownership and documents opt-in failure and time-bound limitations.
 * @evidence contracts/portability.md#os-neutral-implementation Native Node path and filesystem APIs admit an absolute scratch root; argv/cwd retain selected representations and returned PID/signal are native observations, not shell syntax or OS defaults.
 * @evidence contracts/performance.md#efficient-algorithms Each event serializes its actual metadata and returned payload bytes. JSON encoding and string-to-byte conversion temporarily precede budget admission; encoded metadata and payload IO scale with those inputs and add synchronous latency.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each primitive invocation has independent effects; matching command/argv cannot share its observation as a new execution.
 * @evidence contracts/performance.md#bound-retention-and-release-resources One writer retains root/nonce/counters until process exit. Each sink write closes in finally; payloads are capped at 64MiB each and writer output at 256MiB including reserved integrity metadata. Coordinator owns scratch reclamation and writer/child settlement; IO failure can leave partial files and missing evidence.
 */
export declare namespace E2ETrace {
    /**
     * Observe one runtime cleanup without repeating ownership or filesystem work.
     *
     * The returned observer shares an invocation across actual lock, ownership,
     * removal and failure phases. It records caller-computed values only.
     * Disabled tracing allocates no writer; observer errors never replace cleanup
     * results.
     *
     * @evidence contracts/common.md#principled-implementation One token binds the caller's actual cleanup phases and computed classification; an event does not establish an unobserved owner incarnation or successful deletion.
     * @evidence contracts/common.md#clear-and-simple-design A private optional callback reuses the existing writer, metadata schema and error absorption; owner observations preserve the existing scan's values without changing its policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No ownership scan, liveness probe, file observation, policy decision or retry is performed by tracing.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes computed phases from OS ownership proof and documents disabled and failed-sink behavior.
     * @evidence contracts/portability.md#os-neutral-implementation The caller's native directory coordinates and error code are recorded without path rewriting, shell commands or OS-name inference.
     * @evidence contracts/performance.md#efficient-algorithms Enabled metadata encoding and synchronous sink IO scale with actual field/error text; disabled mode returns before copying argv or creating writer state.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each cleanup occurrence owns its effect and observer token; previous classifications cannot certify a later cleanup.
     * @evidence contracts/performance.md#bound-retention-and-release-resources One callback/token lives with the cleanup call and retains no history. Existing writer budgets, append-close lifecycle and coordinator scratch ownership remain unchanged.
     */
    function runtimeCleanup(directory: string, runtimeCacheDir: string, origin?: "ttsx-runtime-cleanup" | "runtime-clean-selection"): ((phase: string, ownership?: string, error?: unknown, ownerObservation?: {
        record: string;
        owner?: {
            hostname: string;
            pid: number;
        };
        result: string;
        errorCode?: string;
        state?: string;
    }) => void) | undefined;
    /**
     * Record already-computed capability cache gates as non-process observations.
     * Disabled tracing performs no sink IO. Writer admission, budgets and failed
     * sink handling are shared with the other private observations; no gate is
     * recomputed and no product result is replaced by an observer failure.
     *
     * @evidence contracts/common.md#principled-implementation Caller-supplied gate values and actual publication branches are observations, not fabricated producer proof or process outcomes.
     * @evidence contracts/common.md#clear-and-simple-design One capability event uses the existing private writer and schema without changing capability response fields.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No process, hash probe, public API or environment selector is added; observer failure remains inside the trace owner.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes computed gates from product evidence and states disabled and failed-sink behavior.
     * @evidence contracts/portability.md#os-neutral-implementation Actual Node argv, cwd and writer identity retain their native representations under the existing absolute scratch admission.
     * @evidence contracts/performance.md#efficient-algorithms Enabled metadata copying, serialization and synchronous sink IO scale with actual text sizes; disabled mode returns before those operations.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each occurrence reports its own decision and cannot substitute an earlier gate outcome.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources This call retains no history or resource; the existing bounded writer owns append-close IO and coordinator-owned scratch lifetime.
     */
    function capabilityResolution(phase: string, data: Readonly<Record<string, string | number | boolean | null | undefined>>): void;
    /**
     * Record a watch-shutdown phase as a non-process observation. Callers report
     * actual promise/callback outcomes and the received stop ID; observation time
     * is not an OS exit time or proof of descendant termination. Disabled tracing
     * performs no sink IO or metadata copying. Sink failures never replace the
     * caller's promise, result, exception or protocol message.
     *
     * @evidence contracts/common.md#principled-implementation Actual caller-supplied phase metadata is recorded without treating observation as a join authority or synthesizing settlement.
     * @evidence contracts/common.md#clear-and-simple-design One non-process event uses the existing private writer, invocation schema, budget and integrity path.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No promise or foreign process method is replaced; no product stream, public API, flag, configuration or test dependency is introduced.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes observed phase time and received stop ID from native lifecycle authority.
     * @evidence contracts/portability.md#os-neutral-implementation Node supplies actual writer PID, argv, cwd and UTC metadata; the existing absolute native scratch admission owns path handling.
     * @evidence contracts/performance.md#efficient-algorithms Enabled argv/metadata copying, JSON encoding and synchronous native sink IO scale with their text sizes and add latency; disabled mode returns before copying.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each phase occurrence describes a distinct caller observation; another occurrence cannot reuse an earlier outcome.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources This call keeps no phase history or handle; the existing writer owns its 256MiB output limit, append-close writes and coordinator-owned scratch cleanup.
     */
    function watchShutdown(phase: string, data: Readonly<Record<string, string | number | boolean | null | undefined>>): void;
    /**
     * Observe the actual source string before runtime preparation, not a launch.
     * UTF-16LE preserves JavaScript code units, including unpaired surrogates;
     * these bytes represent the consumed string, not original disk or emit bytes.
     * Optional served-emit coordinates report the caller's selected ownership
     * metadata, not current artifact identity or successful preparation. Disabled
     * An empty project build may instead report its actual returned failure
     * envelope; that distinct event contains no consumed source or emit claim.
     * Disabled tracing performs no sink IO or source conversion. Observer failure
     * leaves the caller's preparation and exception behavior untouched.
     *
     * @evidence contracts/common.md#principled-implementation The caller supplies its already-read source, filename and selected format; the observation precedes unchanged preparation without certifying parsing success or executable identity. An empty project emit reports only its actual returned build envelope in a distinct failed event, preserving the original fallback and exception.
     * @evidence contracts/common.md#clear-and-simple-design One non-process event and bounded raw-string payload use the existing private writer, invocation schema and integrity policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No source is reconstructed, product result replaced, syntax admitted, or launch inferred from this observation; no public product API or test dependency is introduced.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes consumed UTF-16 code units from disk bytes, process starts and preparation success.
     * @evidence contracts/portability.md#os-neutral-implementation Native filenames and selected format remain caller metadata; Node's explicit utf16le encoding preserves source code units without filesystem case or module-format guessing.
     * @evidence contracts/performance.md#efficient-algorithms Enabled source conversion and payload IO scale with twice the source code-unit count; returned build text is budget-checked and serialized by its actual size. Metadata encoding and synchronous sink IO add latency. Disabled tracing returns before conversion, and oversized source is rejected before allocation.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each preparation observation concerns its actual caller input, not a shared compilation or historical execution answer.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources This operation retains no source history or handle; the existing writer owns bounded payload writes, failure metadata and coordinator-owned scratch cleanup.
     */
    function runtimePreparation(source: string, filename: string, selectedFormat: string, origin: string, emitAttribution?: {
        emittedFile?: string;
        moduleOptions: {
            module?: string;
            target?: string;
        } | null;
        sourceFile?: string;
        selectedTsconfig?: string;
        buildScope?: string;
        /** Actual already-computed orphan cache gates or failed native write. */
        orphanCache?: {
            file?: string;
            sourceHeld?: boolean;
            expectedCompiler?: string;
            currentCompiler?: string;
            lowered?: boolean;
            cacheKeyAvailable?: boolean;
            error?: string;
        };
        nativeBuildFailure?: {
            status: number;
            stdout: string;
            stderr: string;
        };
    }): void;
    /**
     * Observe supported child events without taking transport or kill ownership.
     * Error monitoring preserves Node's ordinary unhandled-error behavior. Close
     * releases these listeners; an unclosed child can retain them indefinitely.
     *
     * @evidence contracts/common.md#principled-implementation Actual spawn, exit and close events remain distinct; native child PID and code/signal are observations, not inferred wrapper counts or descendant joins.
     * @evidence contracts/common.md#clear-and-simple-design One token owns four observation callbacks on the actual maintained ChildProcess and removes remaining callbacks at close.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Supported event listeners and errorMonitor neither replace foreign methods nor convert an unhandled error into handled success; process streams are not consumed here.
     * @evidence contracts/common.md#meaningful-documentation Native prose states event ownership, error behavior and unclosed-listener retention.
     * @evidence contracts/portability.md#os-neutral-implementation Node's spawn/exit/close events and returned native PID/code/signal supply platform observations without guessed Unix state or exact OS start time.
     * @evidence contracts/performance.md#efficient-algorithms Four listener registrations and bounded event count add actual metadata/error-byte serialization and native sink IO; caller event-loop scheduling and child runtime remain delegated.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work One actual child's lifecycle cannot certify an equivalent second launch.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Observation callbacks retain the token/child until actual close and then remove remaining listeners. No deadline or child termination is introduced; a caller's release of event-loop reference does not prove close.
     */
    function asynchronous(token: Token | undefined, child: ChildProcess): void;
    /**
     * Observe exactly one caller-owned synchronous primitive, preserving its
     * returned object and any thrown exception. A thrown call leaves an attempt
     * without a result, which cannot certify completed process observation.
     *
     * @evidence contracts/common.md#principled-implementation The operation is called once and its same result is returned; observer failure cannot substitute a command outcome.
     * @evidence contracts/common.md#clear-and-simple-design This boundary pairs the shared before/after observer around a maintained actual primitive.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No foreign spawn method is replaced; maintained owners supply their unchanged actual call rather than reconstructed source.
     * @evidence contracts/common.md#meaningful-documentation Native prose states result identity, exception preservation and incomplete-attempt scope.
     * @evidence contracts/portability.md#os-neutral-implementation Selected native command/argv/cwd accompany the actual returned Node PID/status/signal; the observer does not reinterpret the platform.
     * @evidence contracts/performance.md#efficient-algorithms One primitive call delegates observer metadata/output-byte and native IO cost before returning; no retries or output traversals beyond the trace sink are added here.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work An independent effectful primitive call cannot be replaced with a matching historical result.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The actual call owner retains process/output authority; the namespace sink owns trace-file writes and coordinator cleanup.
     */
    function synchronous<Result extends SpawnSyncReturns<string | Buffer>>(command: string, args: readonly string[], options: Pick<SpawnSyncOptions, "cwd" | "argv0">, origin: string, operation: () => Result, coordinatorRoot?: string | undefined): Result;
    /**
     * Observation metadata, not a process handle or execution authority.
     *
     * @evidence contracts/common.md#principled-implementation One invocation identity pairs selected arguments with honest before/after call bounds; no PID is claimed before native return.
     * @evidence contracts/common.md#clear-and-simple-design A token holds only invocation metadata while module state owns the sink.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Fields do not substitute for a ChildProcess or certify start/close.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes observation metadata from execution ownership.
     * @evidence contracts/portability.md#os-neutral-implementation Command/argv and optional cwd retain the native spawn inputs; inherited cwd is represented separately from explicit selection.
     * @evidenceExclude contracts/performance.md#efficient-algorithms This token declares fields, not the observer algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This value coordinates no equivalent execution reuse.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources This value owns no process or file handle; writer and caller own their lifetimes.
     */
    interface Token {
        /** Writer-local ordinal; writer pid and nonce complete its identity. */
        invocation: string;
        /**
         * Selected process inputs, or actual writer argv for a non-process
         * observation.
         */
        argv: string[];
        /** Explicit cwd representation, or null for inherited cwd intent. */
        cwd: string | null;
        /** UTC bound before the owning primitive or non-process observation. */
        lower: string;
        /** Maintained observation owner, not an inferred child phase. */
        origin: string;
        /** Explicit argv[0] override, or null for the primitive's default. */
        argv0: string | null;
    }
    /**
     * Observe before one actual synchronous primitive, with disabled sink IO
     * zero. The generated private broker can pass the same coordinator root
     * through its internal arguments without changing the target's supplied
     * environment.
     *
     * @evidence contracts/common.md#principled-implementation Empty opt-in returns undefined before sink work; native call execution remains entirely with the caller.
     * @evidence contracts/common.md#clear-and-simple-design Admission and one attempt event return a small token for the same call.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Observation failures return no token rather than changing command execution or printing to its streams.
     * @evidence contracts/common.md#meaningful-documentation Purpose and timing are explicit in native prose and token fields.
     * @evidence contracts/portability.md#os-neutral-implementation Node validates an absolute coordinator root; cwd preserves supplied path/URL spelling or records inherited intent.
     * @evidence contracts/performance.md#efficient-algorithms Argument copying and cwd text plus delegated sink encoding/native IO scale with input bytes; disabled mode returns before copying.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This observes an independent effectful call, not a reusable completed computation.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned metadata token owns no handle; namespace writer and actual spawn owner control resource lifetimes.
     */
    function begin(command: string, args: readonly string[], options: Pick<SpawnSyncOptions, "cwd" | "argv0">, origin: string, coordinatorRoot?: string | undefined): Token | undefined;
    /**
     * Record a returned primitive result without claiming a child close event.
     * Native failures may return undefined streams; both null and undefined mean
     * absent payload, without invalidating the writer or replacing the result.
     *
     * @evidence contracts/common.md#principled-implementation Native returned PID/status/signal/error and original returned buffers/string values remain distinct from attempt metadata and product outcomes; null or undefined streams retain absent payload references, and encoded returned text is not certified original child bytes.
     * @evidence contracts/common.md#clear-and-simple-design One result event connects the token to optional raw stdout/stderr payload references.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Failed or missing PID is not counted as a launch, and absent output is not fabricated as empty bytes; genuine payload or sink failure still invalidates the writer without replacing the result.
     * @evidence contracts/common.md#meaningful-documentation Native prose states returned-result scope, native absent-stream meaning and absence of descendant-close proof.
     * @evidence contracts/portability.md#os-neutral-implementation Status and signal are used as returned by Node; there is no POSIX interpretation of Windows status or guessed start timestamp.
     * @evidence contracts/performance.md#efficient-algorithms Actual returned text/buffer conversion, payload writes and metadata/error serialization scale with their bytes; budget admission does not bound prior conversion allocation.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Every returned result belongs to its own observed call and cannot stand in for another invocation.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Result observation acquires no child ownership; namespace sink closes writes and coordinator retains/reclaims files after settlement.
     */
    function result(token: Token | undefined, returned: SpawnSyncReturns<string | Buffer>): void;
}
