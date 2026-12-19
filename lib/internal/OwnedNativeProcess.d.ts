import { type SpawnSyncReturns } from "node:child_process";
import type { OwnedSynchronousProcess } from "./OwnedSynchronousProcess";
/**
 * Execute one command under the platform helper's process-tree owner.
 * Cancellation closes the control pipe; completion is accepted only after the
 * helper's joined child and empty-boundary receipt, never merely its exit
 * code.
 *
 * @evidence contracts/common.md#principled-implementation Exact command arguments and environment are sent to the selected native owner; its structurally checked completion receipt supplies tree-shutdown authority before callers release build resources. A missing or invalid proof retains private protocol storage and reports unknown retirement.
 * @evidence contracts/common.md#clear-and-simple-design Node owns asynchronous streams and cancellation while the native helper owns OS containment and wait semantics.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unsupported helper versions and missing cleanup receipts reject; no ordinary uncontained spawn substitutes for cancellation safety.
 * @evidence contracts/common.md#meaningful-documentation Native prose states the pipe and receipt ownership and the absence of a process-exit-only success path.
 * @evidence contracts/portability.md#os-neutral-implementation The published platform helper resolver selects the executable; exact JSON argv/env avoid a new shell quoting layer, including explicit Windows verbatim command lines.
 * @evidence contracts/performance.md#efficient-algorithms Output accumulation follows the caller's spawn buffer policy, while file-backed descriptor outputs remain streaming. Encoding and receipt serialization scale with actual payload bytes.
 * @evidence contracts/performance.md#reuse-equivalent-work Each command has its own containment lifetime and cannot share a result based on matching arguments.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The completion owner waits for helper close and its tree receipt before removing private protocol storage; stream and abort listeners are removed on settlement. Unknown retirement retains the exact reported private path and rejects; qualified closure or external closure verification is required before reclaiming it.
 */
export declare namespace OwnedNativeProcess {
    /**
     * Run a command with Node's synchronous-result shape after real async
     * joining. Explicit input bytes and standard output descriptors are
     * supported. Shell, uid/gid, inherited stdin and additional descriptor modes
     * are refused. Cancellation and timeout force termination of the owned native
     * boundary; a custom softer kill signal is therefore refused. TTSC_BINARY
     * retains its helper authority, so an override must implement this protocol
     * version. The optional internal observer receives the actual retirement
     * class even when cancellation or a compiler error rejects the operation.
     * Unknown retirement preserves protocol inputs and does not certify child
     * closure. Rejected receipts retain native lifetime fields as diagnostic
     * causes. Output fields and extra receipt fields are omitted. Diagnostic data
     * never authorizes release.
     *
     * The receipt directory stays outside the primary and additional consumer
     * roots. The command's working directory supplies the boundary by default. A
     * projectless command uses the system temp marker checks. A permission
     * refusal can advance to another qualified system temporary parent. POSIX
     * working-directory spelling retains parent components for native lookup
     * after following links.
     *
     * Enabled private tracing may receive a frozen scalar copy of an accepted
     * receipt through the existing retirement observer. The original helper has
     * closed before that copy is made. It contains no command or environment data
     * and cannot grant closure authority. Trace IO can change scheduling.
     *
     * @evidence contracts/common.md#principled-implementation A private request carries exact command/options and a structurally checked native receipt is required after helper close; cancellation returns only after joined and empty-boundary proof.
     * @evidence contracts/common.md#clear-and-simple-design Control stdin is separate from target input, target output streams remain unchanged, and one finally owns listeners and private protocol storage.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unsupported modes and incompatible helper overrides reject explicitly rather than falling back to an uncontained child or asserting cleanup from helper exit alone.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain supported descriptor/input modes, forced retirement, helper override compatibility and the opt-in frozen receipt observation's scheduling and authority limits; the namespace describes the native ownership split.
     * @evidence contracts/portability.md#os-neutral-implementation The native helper resolver owns platform and override precedence. JSON argv/env and explicit Windows verbatim mode preserve the command boundary. Win32 resolves drive-relative working directories through node:path. POSIX anchors relative working directories without collapsing parent traversal. The temp allocator qualifies native paths and retries permission refusals before process admission.
     * @evidence contracts/performance.md#efficient-algorithms Piped output is accumulated up to maxBuffer per stream and file-backed outputs stream through inherited descriptors. Input encoding processes only the supplied view bytes; protocol serialization and receipts scale with their payloads. Enabled tracing with an observer alone copies and freezes nine validated scalar fields without traversing arbitrary receipt payloads.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Commands can produce external effects and every admitted invocation has its own process boundary and result.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Abort closes the control pipe, then helper close and its native retirement receipt are awaited before private storage is removed. Missing or failed cleanup proof rejects and retains the exact protocol path; a classified failed spawn removes unused storage. The observer transfers classification to the source-resource owner rather than manufacturing a joined result from helper exit; its optional frozen receipt copy lives with this invocation and may transfer to the caller without retaining streams or mutable receipt data.
     */
    function run(command: string, args: readonly string[], options: OwnedSynchronousProcess.CommandOptions, signal?: AbortSignal, observeRetirement?: (state: "joined" | "not-started" | "unknown", reason?: string, observation?: Readonly<{
        /** Original supervising child's PID, retained after its close. */
        helperPid: number | undefined;
        /** Target PID reported by the accepted native receipt. */
        targetPid: number;
        /** Accepted private protocol version. */
        version: number;
        /** Native target completion code, when supplied. */
        status: number | null;
        /** Native target completion signal, when supplied. */
        signal: string | null;
        /** Actual native cancellation classification. */
        cancelled: boolean;
        /** Accepted original-child join field. */
        directChildJoined: boolean;
        /** Accepted native containment-emptiness field. */
        boundaryEmpty: boolean;
        /** Accepted platform reaping mechanism. */
        orphanReaping: string;
    }>) => void): Promise<SpawnSyncReturns<string | Buffer>>;
}
