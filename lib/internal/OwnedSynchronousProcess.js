"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OwnedSynchronousProcess = void 0;
const HeldTerminationSignals_1 = require("./HeldTerminationSignals");
/**
 * A synchronous resolver task's explicit cancellation and native-command seam.
 * Ordinary compiler callers retain their established synchronous execution.
 * Worker owners supply a relay which joins native process containment before
 * returning, allowing cancellation to unwind normal lock and scratch cleanup.
 *
 * @evidence contracts/common.md#principled-implementation Scope installation is lexical and restored in finally; only an explicitly owned task delegates commands and observes its shared cancellation cell.
 * @evidence contracts/common.md#clear-and-simple-design The namespace owns scoped checkpoints and synchronous delegation; the parent relay owns process launch, containment and joining.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No child-process monkeypatch or inferred empty result substitutes for real command completion; cancellation throws outside the resolver's outcome conversion.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes opt-in worker execution from unchanged synchronous consumers and preserves cleanup responsibilities.
 * @evidence contracts/portability.md#os-neutral-implementation Shared memory and explicit argv/options cross the Node worker boundary; native process differences remain in the supervisor.
 * @evidence contracts/performance.md#efficient-algorithms Checkpoints inspect one atomic cell; sleeps wait on that same cell so cancellation wakes them without polling. Native execution costs remain delegated.
 * @evidence contracts/performance.md#reuse-equivalent-work A scope conveys task ownership only and never caches command results or authorizes reuse of a discovery proof.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Scope state is restored after the synchronous callback; tracked retirement promises remain with the worker request owner until joined.
 */
var OwnedSynchronousProcess;
(function (OwnedSynchronousProcess) {
    /**
     * Carry the selected project's consumer roots through a synchronous task. A
     * nested task adds its boundaries for the duration of its own callback.
     *
     * @evidence contracts/common.md#principled-implementation The producer supplies selected roots before scratch or relay work, and finally restores the prior roots.
     * @evidence contracts/common.md#clear-and-simple-design The same scope provides roots to direct scratch and delegated commands.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The scope never applies task roots to later callers or asynchronous continuations.
     * @evidence contracts/common.md#meaningful-documentation Describes the synchronous scope and its nested ownership.
     * @evidence contracts/portability.md#os-neutral-implementation Holds native path spellings without performing filesystem lookup.
     * @evidence contracts/performance.md#efficient-algorithms Combines distinct outer and inner roots before running the callback.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Scope data grants no cached process or filesystem proof.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The combined root list remains scoped to one callback and no handle is acquired.
     */
    function withProjectRoots(roots, callback) {
        const previous = projectRoots;
        projectRoots = [...new Set([...previous, ...roots])];
        try {
            return callback();
        }
        finally {
            projectRoots = previous;
        }
    }
    OwnedSynchronousProcess.withProjectRoots = withProjectRoots;
    /**
     * Borrow the current synchronous task's scratch boundaries.
     *
     * @evidence contracts/common.md#principled-implementation The active task supplies its selected roots, or an empty list when unscoped.
     * @evidence contracts/common.md#clear-and-simple-design Scratch owners share the same task boundary list.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A caller cannot use this list as physical containment proof.
     * @evidence contracts/common.md#meaningful-documentation Describes the borrowed list's synchronous lifetime.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The accessor performs no native lookup.
     * @evidence contracts/performance.md#efficient-algorithms Returns one borrowed array reference.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The scope grants no reusable result.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The getter retains nothing.
     */
    function additionalProjectRoots() {
        return projectRoots;
    }
    OwnedSynchronousProcess.additionalProjectRoots = additionalProjectRoots;
    /**
     * Run one synchronous payload, restoring a prior scope even on failure.
     * Returning a Promise does not extend this lexical scope until settlement.
     *
     * @evidence contracts/common.md#principled-implementation Entry and successful completion check cancellation; finally restores the previous scope even when admission, callback or completion throws.
     * @evidence contracts/common.md#clear-and-simple-design One saved predecessor supports nesting without an asynchronous context registry.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The actual callback runs under explicit scope; no monkeypatch or unavailable result represents cancellation.
     * @evidence contracts/common.md#meaningful-documentation Native prose states restoration and the synchronous lifetime limit for returned Promises.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Scope installation sequences opaque callbacks and cancellation checks; command and filesystem representation remain with the supplied owner.
     * @evidence contracts/performance.md#efficient-algorithms A saved reference and two delegated checks surround the callback; callback costs and native blocking remain its owner's responsibility.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Every invocation runs its own effectful callback and establishes no equivalent-result reuse.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Finally restores the previous reference; task-created promises and failures stay in caller-owned collections for later joining rather than being silently discarded.
     */
    function run(scope, callback) {
        const previous = current;
        current = scope;
        try {
            checkpoint();
            const result = callback();
            checkpoint();
            return result;
        }
        finally {
            current = previous;
        }
    }
    OwnedSynchronousProcess.run = run;
    /**
     * Reject cancelled payload work with AbortError. Cleanup must instead finish
     * its ownership transitions, optionally observing cancelled without
     * throwing.
     *
     * @evidence contracts/common.md#principled-implementation The shared admission state determines cancellation and produces the documented AbortError rather than a degraded plugin result.
     * @evidence contracts/common.md#clear-and-simple-design One predicate and one exception separate admission from cleanup policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Real cancellation is thrown; no success value or empty result impersonates completed work.
     * @evidence contracts/common.md#meaningful-documentation Native prose identifies the error and explains why cleanup must not use this throwing guard.
     * @evidence contracts/portability.md#os-neutral-implementation Atomics and DOMException provide the same shared-cell and AbortError contract across supported Node platforms.
     * @evidence contracts/performance.md#efficient-algorithms One delegated atomic observation and at most one exception allocation perform the guard.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Cancellation is mutable admission state and is observed anew rather than cached.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The guard opens no resource and retains no error after throwing; lexical cleanup remains with callers.
     */
    function checkpoint() {
        if (cancelled())
            throw new DOMException("ttsc: operation cancelled", "AbortError");
    }
    OwnedSynchronousProcess.checkpoint = checkpoint;
    /**
     * Identify withdrawn payload admission without interrupting cleanup. No
     * installed scope means ordinary synchronous work remains admitted.
     *
     * @evidence contracts/common.md#principled-implementation Only an installed scope's first shared Int32 cell determines this task's cancellation; nonzero values uniformly withdraw admission.
     * @evidence contracts/common.md#clear-and-simple-design A boolean observation allows cleanup to choose its own grace without throwing midway through release.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts An atomic shared value is cancellation authority; elapsed time or process-name guesses are not substituted.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes nonthrowing cleanup observation from ordinary unscoped admission.
     * @evidence contracts/portability.md#os-neutral-implementation SharedArrayBuffer and Atomics.load avoid platform-specific worker signaling conventions.
     * @evidence contracts/performance.md#efficient-algorithms Each scoped call creates one short typed view and loads one cell; it scans no task collection.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A cancellation cell may change between calls, so prior observations cannot be reused.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The temporary view retains no independent handle or asynchronous work after return.
     */
    function cancelled() {
        return (current !== undefined &&
            Atomics.load(new Int32Array(current.cancel), 0) !== 0);
    }
    OwnedSynchronousProcess.cancelled = cancelled;
    /**
     * Sleep between payload attempts; a cancelling owner stores the cell and
     * notifies it to wake the wait. Native scheduling can delay resumed
     * execution.
     *
     * @evidence contracts/common.md#principled-implementation Checks before and after Atomics.wait cover cancellation before admission, during the wait and before subsequent work.
     * @evidence contracts/common.md#clear-and-simple-design The cancellation cell doubles as the wait address; ordinary callers use a fresh zero cell.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Shared-cell notification interrupts the actual wait instead of substituting a delayed cancellation result.
     * @evidence contracts/common.md#meaningful-documentation Native prose states store-plus-notify ownership and avoids claiming a hard scheduling deadline.
     * @evidence contracts/portability.md#os-neutral-implementation Node shared-memory waits replace shell sleeps and preserve the ordinary synchronous wait behavior; the shared wait sets held termination listeners aside so each platform's default signal action ends a blocked process.
     * @evidence contracts/performance.md#efficient-algorithms One blocking wait avoids active polling; timeout and native scheduling govern the suspension's duration.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each sleep sequences its own payload attempts and produces no reusable result.
     * @evidence contracts/performance.md#bound-retention-and-release-resources No timer or child is installed; the synchronous wait and temporary view end on notification, value mismatch or timeout before the final guard.
     */
    function sleep(milliseconds) {
        checkpoint();
        const state = new Int32Array(current?.cancel ?? new SharedArrayBuffer(4));
        HeldTerminationSignals_1.HeldTerminationSignals.wait(state, 0, 0, milliseconds);
        checkpoint();
    }
    OwnedSynchronousProcess.sleep = sleep;
    /**
     * Delegate a command only through the installed owner's synchronous relay.
     * Undefined means no relay is installed; callers retain their native path.
     *
     * @evidence contracts/common.md#principled-implementation The relay receives the original command and argv with caller and task boundaries combined. Cancellation guards run before and after completion.
     * @evidence contracts/common.md#clear-and-simple-design Optional delegation preserves ordinary synchronous callers without importing supervisor policy here.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Undefined denotes absent delegation, never fabricated command success; the relay must return the actual joined command result.
     * @evidence contracts/common.md#meaningful-documentation Native prose identifies optional delegation and the ordinary caller's fallback responsibility.
     * @evidence contracts/portability.md#os-neutral-implementation Node spawn argument/options types cross the seam without shell string assembly; native containment remains the relay owner's responsibility.
     * @evidence contracts/performance.md#efficient-algorithms Scoped launches merge root lists once before delegating native execution, output and joining.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Effectful commands are never cached or deduplicated by this seam.
     * @evidence contracts/performance.md#bound-retention-and-release-resources This function retains no child itself; the supplied relay owns actual containment and completion before returning, while scope restoration belongs to run.
     */
    function launch(command, args, options) {
        if (current?.launch === undefined)
            return undefined;
        checkpoint();
        const result = current.launch(command, args, projectRoots.length === 0
            ? options
            : {
                ...options,
                additionalProjectRoots: [
                    ...new Set([
                        ...projectRoots,
                        ...(options.additionalProjectRoots ?? []),
                    ]),
                ],
            });
        checkpoint();
        return result;
    }
    OwnedSynchronousProcess.launch = launch;
    /**
     * Register an original retirement promise for the asynchronous owner to join.
     * True means registration occurred, so a producer must keep that work
     * referenced until closure; this function neither awaits nor removes
     * entries.
     *
     * @evidence contracts/common.md#principled-implementation The original promise is retained, including rejection, while an attached rejection handler prevents an unhandled notification before the owner joins it.
     * @evidence contracts/common.md#clear-and-simple-design The registration boolean lets producers preserve ordinary unref behavior while scoped work remains alive through joining.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Registering actual exit/close promises never certifies closure merely from a termination request; rejection remains in the original promise.
     * @evidence contracts/common.md#meaningful-documentation Native prose states registration, keepalive ownership and the absence of awaiting or collection removal here.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Promise registration interprets no native process or filesystem representation; producers supply actual native closure promises.
     * @evidence contracts/performance.md#efficient-algorithms One Set insertion and rejection-handler attachment avoid scanning previously registered work; costs scale with distinct promise registrations.
     * @evidence contracts/performance.md#reuse-equivalent-work Set identity prevents duplicate references to the same promise; no result equivalence or shared command execution is inferred.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Caller-owned entries remain for the request lifetime until its asynchronous owner joins and releases the collection; this registration operation schedules no collection cleanup.
     */
    function track(retirement) {
        if (current?.retirements === undefined)
            return false;
        current.retirements.add(retirement);
        void retirement.catch(() => undefined);
        return true;
    }
    OwnedSynchronousProcess.track = track;
    /**
     * Preserve original ownership failures across legacy unavailable conversion.
     * The asynchronous owner reports the collected failures after joining work;
     * absent scope or collection means this reporting seam does nothing.
     *
     * @evidence contracts/common.md#principled-implementation The original error is appended before a cleanup caller throws, so a legacy catch cannot erase the asynchronous owner's failure record.
     * @evidence contracts/common.md#clear-and-simple-design One optional caller-owned array separates failure recording from later aggregate publication.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Recording preserves the actual failure rather than treating an unavailable outcome as successful cleanup.
     * @evidence contracts/common.md#meaningful-documentation Native prose states deferred reporting and the ordinary unscoped no-op behavior.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Appending an opaque failure interprets no platform-specific errno or native ownership state.
     * @evidence contracts/performance.md#efficient-algorithms One append retains a reference per reported failure without formatting errors or traversing prior records.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each occurrence is preserved as reported; error identity does not authorize skipping a distinct failed ownership transition.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The caller's request collection retains original errors until aggregate reporting and request release; this seam owns no independent handle or asynchronous task.
     */
    function reportFailure(error) {
        current?.failures?.push(error);
    }
    OwnedSynchronousProcess.reportFailure = reportFailure;
})(OwnedSynchronousProcess || (exports.OwnedSynchronousProcess = OwnedSynchronousProcess = {}));
let current;
let projectRoots = [];
//# sourceMappingURL=OwnedSynchronousProcess.js.map