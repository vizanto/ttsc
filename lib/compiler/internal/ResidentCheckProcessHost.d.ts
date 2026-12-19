import type { ResidentCheckProcessOptions } from "./ResidentCheckProcessOptions";
import type { ResidentCheckResult } from "./ResidentCheckResult";
/**
 * Worker-owned FIFO JSON-line transport for a `check-serve` sidecar.
 *
 * A watch session serializes cycles, but the client still queues replies so a
 * caller cannot accidentally pair a late response with the next request. Any
 * framing failure retires the process; the launcher can fall back to an
 * ordinary one-shot command after joining the original child. An unjoined child
 * cannot authorize that replacement.
 *
 * The caller owns disposal. Requests have no deadline, and outstanding request
 * count and reply-line size are not capped; a slow live check remains pending.
 * This loop owns the child independently of launcher callbacks. Retirement
 * stops JSON-line assembly, drains raw output, and waits for actual close. A
 * one-second grace period starts after stdin finishes, followed by forced
 * termination and a one-second join deadline. Pending stdin writes have a
 * one-second flush deadline once the retiring call stack yields. An unjoined
 * deadline releases this client's pipes, request listeners, timers and
 * event-loop process reference while keeping joining failed; the client object
 * still holds its ChildProcess. It neither kills unrelated descendants nor
 * certifies their termination. A forced or unjoined process is not a graceful
 * shutdown. These delays are event-loop timer policies, not hard elapsed-time
 * bounds; synchronous blocking or callback starvation can postpone their
 * delivery.
 *
 * @evidence contracts/common.md#principled-implementation One positional reply consumes one queued cycle; invalid framing or shape retires the stream so a delayed reply cannot answer a different cycle.
 * @evidence contracts/common.md#clear-and-simple-design One client owns its child, line reader, FIFO and failure state; private parsing and settlement keep transport policy separate from the watch coordinator's fallback.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Protocol validation uses the declared reply fields, and transport failure is rejection rather than a fabricated successful check or a consumer-specific recovery.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain FIFO ownership, retirement, caller disposal and the absence of request bounds, following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Node spawns the supplied native executable with an argv array and pipe streams, without shell quoting; cwd and environment retain caller-provided native semantics.
 * @evidence contracts/performance.md#efficient-algorithms A head cursor consumes replies with amortized constant queue work and failure drains outstanding requests once. Writing and decoding visit line bytes; caller-defined serialization belongs to the client. Stderr decoding and concatenation scan the new chunk plus retained tail before truncation. Native spawn, check execution and shutdown completion remain delegated and event-loop scheduled.
 * @evidence contracts/performance.md#reuse-equivalent-work One startup-selected child is shared across FIFO cycles, but its native session can update or reconstruct Program generations. Changed/external paths travel with each request and the watch owner replaces the process on configuration/plugin identity changes; the client does not reuse a response or certify every custom host's internal Program cache.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Each settled slot releases its request; retirement clears the queue, stops line assembly and drains raw output until actual close or the failed join deadline. That deadline releases owned transport handles and callbacks without claiming the physical child or unrelated descendants joined; live request count and line bytes have no fixed cap.
 */
export declare class ResidentCheckProcessHost {
    private readonly child;
    private readonly pending;
    private pendingHead;
    private readonly reader;
    private failure;
    private stderr;
    private readonly exited;
    private closing;
    private didClose;
    private forced;
    private flushDeadline;
    private terminationTimer;
    private terminationDeadline;
    private releaseTransport;
    constructor(options: ResidentCheckProcessOptions);
    /**
     * Write one caller-serialized JSON line and wait for its reply.
     *
     * Replies are paired with requests in FIFO order. A request made after the
     * process failed, or whose line cannot be written, rejects with the failure
     * that retired the process, so the caller can fall back to a one-shot check
     * for that cycle.
     *
     * The client serializes before crossing the worker boundary. A closed input
     * retires the host and rejects its other pending calls.
     *
     * @evidence contracts/common.md#principled-implementation The caller supplies one serialized line, and each successfully enqueued call keeps its own FIFO slot until a validated reply or shared retirement settles it.
     * @evidence contracts/common.md#clear-and-simple-design Pre-write validation remains local; write failures use the same settlement and retirement operations as pipe and protocol failure.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A closed pipe retires all pending requests rather than treating the host as healthy with one exceptional caller.
     * @evidence contracts/common.md#meaningful-documentation Separate paragraphs document serialized input, reply ordering, rejection scope and closed-input effects, applying the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation JSON lines pass native change paths as data over Node's stdin stream, without constructing a shell command or converting native separators.
     * @evidence contracts/performance.md#efficient-algorithms Writing visits serialized input bytes; enqueueing and settlement have amortized constant queue work plus reply parsing. Native check work is delegated rather than bounded by transport cost.
     * @evidence contracts/performance.md#reuse-equivalent-work Each cycle is sent to the existing fixed-configuration Program owner; changes are effectful transitions and are not coalesced merely because request values match.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The transport retains one resolver pair and its queued line per outstanding call until reply or retirement; live requests wait without an implicit timeout or population limit.
     */
    request(line: string): Promise<ResidentCheckResult>;
    /**
     * Retire the sidecar: reject pending requests and close its request stream.
     * Idempotent; a process that already failed is left as is.
     *
     * @evidence contracts/common.md#principled-implementation Setting failure before rejecting the detached FIFO makes disposal terminal; subsequent replies and requests cannot revive the child.
     * @evidence contracts/common.md#clear-and-simple-design Disposal enters the same retirement path as transport failure instead of maintaining a second cleanup sequence.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Cleanup ends the actual owned streams and attempts child termination; it does not disguise a pending request as a successful result.
     * @evidence contracts/common.md#meaningful-documentation The native comment states terminal rejection and repeated-call behavior, following the documentation skill's ownership guidance.
     * @evidence contracts/portability.md#os-neutral-implementation Owned stream EOF and forced signaling use Node's supported APIs without shell or POSIX process-tree commands.
     * @evidence contracts/performance.md#efficient-algorithms Retirement visits each outstanding request once and releases the queue in linear time rather than repeatedly shifting all remaining entries.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Disposal ends the owner and produces no computation that another request may reuse.
     *
     * @evidence contracts/performance.md#bound-retention-and-release-resources Disposal clears pending callbacks and requests stdin EOF while preserving output until actual close or a failed join timer. Failed join destroys/unrefs owned transport and removes request listeners without proving child/descendant termination; timer delivery depends on the event loop, and the client object can still retain its ChildProcess.
     */
    dispose(): void;
    /**
     * End the request stream and await the owned child's actual close event. A
     * forced, signalled or nonzero exit rejects; repeated calls share
     * retirement.
     *
     * @evidence contracts/common.md#principled-implementation EOF is sent on the owned input and success requires the child's actual close with status zero, never merely a successful kill request.
     * @evidence contracts/common.md#clear-and-simple-design Retirement and join are shared with dispose; this awaitable boundary adds exit validation for callers that must release process ownership.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Forced and unknown termination remain failures rather than fabricated graceful completion.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the child-close authority, success condition and repeated-call behavior.
     * @evidence contracts/portability.md#os-neutral-implementation Native stdin EOF and child close events work through Node's process API; forced signalling is a failure rather than a portable graceful-stop assumption.
     * @evidence contracts/performance.md#efficient-algorithms Closing performs one retirement traversal and constant-time exit validation; no polling population grows over the lifetime.
     * @evidence contracts/performance.md#reuse-equivalent-work Repeated closes reuse the single actual-exit promise but never reuse an earlier process's exit as proof for another child.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Actual close clears termination timers. A failed event-loop-scheduled join deadline destroys/unrefs transport and removes request listeners while retaining terminal failure; unref releases event-loop liveness, not the client object's ChildProcess reference or proof of physical child/descendant termination.
     */
    close(): Promise<void>;
    /**
     * Await actual retirement before a transport-failure fallback starts. A known
     * failed child may be replaced; an unjoined child may not.
     *
     * @evidence contracts/common.md#principled-implementation A replacement can start only after the original child's close event releases its native ownership.
     * @evidence contracts/common.md#clear-and-simple-design The transport owner exposes joining separately from graceful status validation for the supported recovery policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts An elapsed deadline rejects instead of treating a still-live process as retired.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes recovery's known failed exit from shutdown's graceful success requirement.
     * @evidence contracts/portability.md#os-neutral-implementation The actual close event, rather than a signal result or native PID spelling, establishes retirement on each platform.
     * @evidence contracts/performance.md#efficient-algorithms This accessor returns the existing promise without adding a child listener or polling filesystem/process state; subscriber work belongs to the caller.
     * @evidence contracts/performance.md#reuse-equivalent-work Every waiter shares this child's terminal event; a replacement always owns a new promise.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Waiters share actual close or, after retirement begins, its event-loop-scheduled failed join deadline. Waiting alone starts no termination timer; a live unretired child can remain pending without a deadline, and an unjoined owner remains failure.
     */
    waitForExit(): Promise<void>;
    private rejectExit;
    private onLine;
    private settle;
    private fail;
    private terminate;
    private startTerminationGrace;
    private forceTerminationAndJoin;
    private static ignoreTransportError;
    private exitError;
}
