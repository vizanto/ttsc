import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
import { ResidentCheckProcessPool } from "../ResidentCheckProcessPool";
import type { ResidentCheckWatchChange } from "./ResidentCheckWatchChange";
import type { RunBuildOptions } from "./RunBuildOptions";
/**
 * Watch coordinator for retained project selection, resident check hosts and
 * upstream incremental state across both analysis and emitting watch cycles.
 *
 * The selected project and compatible check-stage processes stay resident
 * across ordinary source and data edits in both `--noEmit --watch` and emitting
 * `--watch` sessions. Compiler-only membership changes retain selection and
 * sidecars while invalidating their Programs. Config, plugin contributor and
 * declared reload-input changes reset the session. Pure Program-source edits
 * reuse the already published project-input topology without re-spawning native
 * `project-inputs` discovery. In an analysis cycle, resident-capable transform
 * hosts also retain their Programs. An eligible linked check and transform use
 * the same resident Program. Other transform hosts run their `check` verb once
 * per cycle. Emitting cycles run resident checks first, then emit through
 * transform hosts or upstream incremental `tsgo` state (`emit.tsbuildinfo`).
 *
 * The watch launcher must serialize cycles and use reload when invocation
 * selection or startup environment changes. A session does not independently
 * compare every option/environment field before reusing its cached context.
 * `TTSC_WATCH_DEBUG_INPUTS` reports why selection is reset and the active
 * sidecar count being retired, distinguishes a failed resident transport, and
 * names each resident reply's telemetry, each recovery check and the private
 * incremental-state directory.
 *
 * @evidence contracts/common.md#principled-implementation Stable invocation and serialized cycles let resident checks and transforms retain their Programs across compatible edits. The shared no-emit plan selects one resident host for both stages when the same Program qualifies. Program invalidation keeps the selected execution and sidecars. Explicit reload and changed physical project-input topology reset selection. Initial capture and warm refresh await publication before retaining topology, and warm refresh publishes declared aliases even when physical dependencies match.
 * @evidence contracts/common.md#clear-and-simple-design The session owns selected execution, dependency snapshot, process identities and per-entry delivery buffers while shared BuildExecution owns one-shot phase and failure policy. Initial capture wraps the existing discovery callback, and warm refresh joins discovery, comparison and watch registration without another topology owner.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Capability-aware residency retains the actual transport-failure one-shot path and distinct configured check positions. Pending or rejected registration cannot restamp topology, and unchanged physical dependencies cannot bypass declared-alias publication.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state supported lanes, reset causes and the caller's serialization/stable-invocation premise; private capture and refresh prose distinguish committed topology, physical comparison and declared-alias publication, while run and dispose document lifecycle effects.
 * @evidence contracts/portability.md#os-neutral-implementation Native filesystem checks, cache touch helpers and child creation retain selected binary paths and delegated executable/argv/environment handling. BuildExecution owns native discovery and path normalization; initial capture forwards its snapshot without native operations and warm comparison preserves physical and declared representations.
 * @evidence contracts/performance.md#efficient-algorithms Per-cycle planning and key serialization process configured entries. Standalone entries accumulate buffered edits, while the shared host consumes one normalized request directly. Startup environment construction runs when a process is acquired. Sorting/comparison bytes, native cache observations, subscribed input discovery and delegated checks add work. Warm source-only edits skip native project-input discovery and publication. Accumulated output can repeatedly copy earlier phase text.
 * @evidence contracts/performance.md#reuse-equivalent-work Process keys include binary/name/argv/compiler payload, while stable invocation context and reload guard the remaining startup inputs. Resident check hosts serve both analysis and emitting watch cycles, and upstream incremental state (`check.tsbuildinfo` / `emit.tsbuildinfo`) carries direct TypeScript-Go checks and emits across cycles. Accepted snapshots serve warm topology comparison only after watch registration completes and are reused without rediscovery across pure source edits. Emitting transform hosts reuse descriptor and plugin selection, then load a fresh native Program.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Upstream incremental build info (`check.tsbuildinfo` / `emit.tsbuildinfo`) lives in one session-allocated directory under the OS temporary root, removed by reset, dispose and close only while its captured identity still holds; a killed process leaves it to the OS temporary root. Initial capture closes over the session and caller for its build; warm handoff retains the previous and next snapshots until successful registration replaces the accepted population, while rejection preserves it. Reset clears active maps, execution, snapshots and private build info while retiring children and join promises remain separately retained. Unknown joins retain rejection and prevent replacement; delegated termination is not descendant settlement. Stable options bound active process keys by configured checks, but pending unique paths and repeated disposal chains have no independent historical ceiling.
 */
export declare class ResidentCheckWatchSession {
    private readonly pool?;
    private execution;
    /** A linked host has one cache record regardless of its registration count. */
    private readonly binaries;
    /** Undelivered changes keyed by configured check position, not process key. */
    private readonly pendingChanges;
    /** Latest normalized dependency population, plus declared watch aliases. */
    private projectInputs;
    /** Sorted paths workspace ownership consulted, watched beside the rules'. */
    private workspaceInputFiles;
    private entrySources;
    private workspaceSources;
    private entryWorkspace;
    /**
     * Sidecars acquired for the stable invocation, dedicated or leased from the
     * shared pool; reset releases every key.
     */
    private readonly processes;
    private readonly retiringProcesses;
    private retirement;
    private closed;
    private generation;
    /**
     * Private directory of the upstream incremental state (`check.tsbuildinfo`
     * and `emit.tsbuildinfo`), once made.
     */
    private buildInfo;
    /**
     * The root project's own result of the last cycle, before its delegated
     * workspace checks, with the check report those checks follow and whether the
     * cycle's emit wrote current outputs. An emitting cycle's result carries the
     * Program files its emit reported. Only that generation's cycle in which
     * nothing but a delegated project changed may reuse it.
     */
    private root;
    /** Whether the current cycle reused {@link root} instead of checking. */
    private replayed;
    /**
     * Create a session with no selection yet.
     *
     * @param pool Processes the watch shares among its sessions. A check host
     *   that declares `residentCheckProjects` leases its process there, so every
     *   project of the watch with the same host and environment shares one
     *   process; without a pool, or for any other host, the session starts
     *   dedicated processes.
     */
    constructor(pool?: ResidentCheckProcessPool | undefined);
    /**
     * Run one serialized watch cycle through the shared build/check policies.
     * Options identifying the invocation and startup environment must remain
     * stable until reload; callers must not run overlapping cycles.
     *
     * The first cycle, and any cycle after `change.reload`, resolves the project
     * and plugins. Compatible check entries then stay resident across both
     * analysis and emitting cycles. A combined analysis cycle routes both stages
     * through the planned resident host. Otherwise, transform hosts run their
     * resident or one-shot `check` after the check stage. Direct `tsgo` emits run
     * incrementally through private `emit.tsbuildinfo`, and emitting transform
     * hosts reuse selection while loading a fresh native Program each cycle. A
     * resident process that fails is retired and its entry falls back to the
     * one-shot check for that cycle. Plugin and project watch handoffs complete
     * before checks begin; reused topology is republished through the same
     * completion boundary. A cycle in which only a delegated workspace project
     * changed reuses the root project's own result and runs only the delegated
     * checks, as long as the root's outputs are current, the way tsc's watch does
     * no work for a project none of whose inputs changed.
     *
     * @evidence contracts/common.md#principled-implementation Analysis and emitting cycles share one-shot diagnostic/failure policy: check-stage sidecars stay resident on both lanes, direct `tsgo` checks and emits use private upstream build info, only emitting transform hosts load a fresh native Program, and reload, missing binaries and changed normalized dependency topology cold-resolve the next execution.
     * @evidence contracts/common.md#clear-and-simple-design The cycle separates setup/reuse, topology refresh, ordered checks and final diagnostics/timing, delegating each phase to its owning shared operation.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Failed resident transport retires that process and uses the established real check command; the fallback neither drops forwarded compiler options nor converts a nonzero check into success.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs document serialization, stable startup inputs, reload and failed-sidecar behavior instead of claiming arbitrary option changes are handled automatically.
     * @evidence contracts/portability.md#os-neutral-implementation Native binary existence and cache freshness use filesystem helpers; all commands preserve selected cwd and use native process/environment abstractions without shell interpolation.
     * @evidence contracts/performance.md#efficient-algorithms Warm cycles avoid project/plugin re-resolution until a missing binary or changed subscribed topology resets selection. Check-stage sidecars stay resident on both analysis and emitting cycles, direct `tsgo` checks and emits reuse private incremental build info, and only emitting transform hosts still run whole-program native work; existence/cache touches, optional onProjectInputs discovery, command/key construction, per-entry unions/sorts, delegated host work and output normalization/merging retain their actual entry/text/byte costs.
     * @evidence contracts/performance.md#reuse-equivalent-work Selected context and capable check hosts survive stable cycles. Shared analysis runs both stages on one Program; a change request updates it or a standalone resident according to the actual watch delta. Direct `tsgo` checks and emits carry private incremental state. An emitting transform host loads a fresh Program. Reload and topology transitions reset selection. A delegated-only change reuses the root's own result and current outputs within the same generation.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The session retains active sidecars and per-entry pending changes; transport failure retires its process and awaits actual close before fallback. Reset clears active state but not unknown retiring ownership or its rejection. Unconsumed path sets have no finite bound while an earlier entry repeatedly fails; child close does not certify descendants.
     */
    run(options: RunBuildOptions, change?: ResidentCheckWatchChange): Promise<TtscBuildResult>;
    private runCycle;
    /**
     * The session's private upstream build-info file, in a directory this session
     * allocated under the OS temporary root on first use. Every watch process
     * owns its own, so several watches over the same sources never share compiler
     * state, and the project and its cache stay untouched (#1866). Allocation
     * failure leaves the check non-incremental.
     *
     * The files outlive a reload: upstream reads its build info against the
     * compiler version, the options and every file's hash, as `tsc --incremental`
     * does when its configuration changes, so an edited tsconfig, lint config or
     * plugin re-checks only what moved. Close releases them.
     */
    private buildInfoFile;
    /** Remove one build-info file of this session's directory, if any. */
    private discardBuildInfo;
    /** Remove the build-info directory if it is still the one this session made. */
    private releaseBuildInfo;
    /**
     * Request termination of every retained sidecar and discard session state.
     * This initiates retirement synchronously; a later run awaits actual child
     * close before selecting a fresh session. Use close for terminal, awaitable
     * release. Child termination and queued-request rejection belong to the
     * process owner.
     *
     * @evidence contracts/common.md#principled-implementation Reset visits each owned process before clearing its map and discards pending changes, dependency snapshot and selected execution together.
     * @evidence contracts/common.md#clear-and-simple-design Disposal uses the same reset boundary as topology transitions, keeping resource and cached-selection release in one place.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Release calls the supported child disposal API rather than replacing process methods or marking still-owned resources as successful check results.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes synchronous initiation, joined reuse and terminal close.
     * @evidence contracts/portability.md#os-neutral-implementation Platform-specific child termination is delegated to ResidentCheckProcess; this coordinator does not assume a POSIX signal guarantees process-tree exit on every OS.
     * @evidence contracts/performance.md#efficient-algorithms Reset deduplicates active and retiring children, traverses that population and collects previous/current promise outcomes; delegated disposal can reject queued child requests. Maps clear without a separate path-by-path pending-request scan, while debug serialization and callbacks add their own costs.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Disposal invalidates shared execution ownership rather than establishing reusable computation.
     *
     * @evidence contracts/performance.md#bound-retention-and-release-resources Every retained process receives retirement before map ownership is cleared; known failed exits can be replaced only after actual close, while unknown joins reject. Buffers and selected state release immediately and the generation rejects late work.
     */
    dispose(): void;
    /**
     * Terminally close this session and await every retained or retiring child.
     * Unlike dispose, later runs are rejected and cannot start a fallback.
     *
     * @evidence contracts/common.md#principled-implementation Terminal admission closes before owned processes are retired, and completion awaits their actual child-close outcomes.
     * @evidence contracts/common.md#clear-and-simple-design The same reset boundary owns reusable disposal and terminal closure, with a separate admission flag for their different public contracts.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Closing forbids subsequent process acquisition or fallback and retains failed or unknown retirement as rejection.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes terminal closure from the compatible reusable dispose operation.
     * @evidence contracts/portability.md#os-neutral-implementation Native EOF and close validation belong to each process owner; the session joins outcomes without assuming POSIX signal behavior on Windows.
     * @evidence contracts/performance.md#efficient-algorithms Terminal reset deduplicates active and retiring children and observes their joins alongside the previous retirement promise. Outcome/failure collection and delegated queued-request disposal contribute work; unknown joins can reject at the child owner's event-loop deadline rather than becoming successful closes.
     * @evidence contracts/performance.md#reuse-equivalent-work Repeated terminal closes share the retirement promise, while subsequent computation is forbidden by terminal admission.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Closing releases maps and selected state immediately but retains join promises until every actual child outcome settles; failed or unknown ownership remains rejection.
     */
    close(): Promise<void>;
    private assertOpen;
    private resetForRun;
    /** Release selection immediately and join its children before replacement. */
    private reset;
    private trackRetirement;
    /**
     * Retain discovered project topology after its watch owner confirms the
     * publication; rejected registration leaves the previous snapshot intact.
     */
    private captureProjectInputs;
    /**
     * Refresh normalized Program topology while always publishing declared alias
     * updates to the watcher, even when physical dependency identity is
     * unchanged. Await registration before checks reuse the selected execution.
     */
    private refreshProjectInputTopology;
    /** Watch what workspace ownership consulted this cycle beside the rules'. */
    private publishWorkspaceInputs;
    /**
     * Deliver changes in configured order, retaining later entries' undelivered
     * requests after an earlier failure. Process sharing never shares away a
     * configured check invocation.
     */
    private runCheckPlugins;
    /** Run both analysis stages and publish the owning Program's workspace inputs. */
    private runSharedCheck;
    /**
     * Run the analysis cycle's transform hosts after successful check hosts, as
     * BuildExecution.runAnalysisTransformHosts does for a one-shot build. A
     * shared host that declares `residentCheck` answers through `check-serve` and
     * keeps its Program between cycles; any other host runs its one-shot `check`.
     * Returns undefined when the selection has no transform plugin.
     */
    private runTransformHosts;
    /**
     * Deliver one entry's request to its resident host, starting the host on
     * first use. A failed transport retires the host, waits for its actual close
     * and runs the entry's one-shot fallback for this cycle; the next cycle gets
     * one clean respawn attempt.
     */
    private requestResident;
}
