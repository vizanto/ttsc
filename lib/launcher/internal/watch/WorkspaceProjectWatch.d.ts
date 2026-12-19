import type { ResidentCheckProcessPool } from "../../../compiler/internal/ResidentCheckProcessPool";
import { ResidentCheckWatchSession } from "../../../compiler/internal/build/ResidentCheckWatchSession";
import type { RunBuildOptions } from "../../../compiler/internal/build/RunBuildOptions";
import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
import { AsyncWatchTopology } from "./AsyncWatchTopology";
import type { WatchTopologyWorkerProtocol } from "./WatchTopologyWorkerProtocol";
/**
 * Run a watch cycle's delegated workspace project checks as a one-shot check
 * runs them, and watch each delegated project so a change to it starts a
 * cycle.
 *
 * A cycle's hook checks each reached config with the same options a one-shot
 * check uses. A project keeps its last result until its own watch topology
 * reports a change, and the result replays the configs it delegated so the
 * cycle reaches the same projects. Projects no cycle reaches are closed.
 *
 * Delegated checks run either synchronously through `checks()` as a one-shot
 * check or asynchronously through `checksAsync()`, where each delegated project
 * retains its own `ResidentCheckWatchSession` across edits. Each project's
 * watchers live on their own worker thread, so an event during a check is
 * delivered once it returns rather than lost.
 *
 * An asynchronous cycle registers a newly reached project's watch before the
 * project's resident check, as the consumer's own watch does. Every resident
 * check of a listed project publishes its plugin and project inputs through the
 * watch before reading them, and stale workspace-ownership inputs mark the
 * project and start a cycle. The watch then takes the check's Program files
 * instead of listing the project again, and no second check follows
 * (samchon/ttsc#2012).
 *
 * Any other project first reached in a cycle is checked before its watchers
 * exist, so an edit between that check's reads and the registration would go
 * unseen. After registering, the project is checked once more off the cycle; a
 * different result replaces the stored one and starts a cycle. The same check
 * follows a publication that changed what the project's watchers observe.
 *
 * @evidence contracts/common.md#principled-implementation Delegated configs come from the checks' own reports and each is checked through its own project options (sync one-shot or per-project resident session), so watch and one-shot report the same projects with the same output; reuse rests on each project's own topology notifications. A watch registered before a check observes every read the check makes, which is the consumer watch's own ordering.
 * @evidence contracts/common.md#clear-and-simple-design One owner holds per-project results, delegations, resident sessions and topologies; createWorkspaceProjectChecks keeps queueing, cycle claims and output assembly for both lanes.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A project registered only after its check, or republished, is checked again instead of being assumed unchanged; a project whose watch cannot register is checked on every cycle.
 * @evidence contracts/common.md#meaningful-documentation The paragraphs state reuse, replay, closing, the registration order of resident checks and the registration window the second check closes for the others.
 * @evidence contracts/portability.md#os-neutral-implementation Each project's watch is an AsyncWatchTopology, which owns native identity and backend policy; this owner handles config paths as the checks report them.
 * @evidence contracts/performance.md#efficient-algorithms A cycle runs a delegated check only for a new or changed project; an unchanged project costs one replay. A new project in an asynchronous cycle costs one resident check, whose report answers its root project's first membership, while a project it references lists once at registration, and again only when the registered directories hold an entry its listing never read (#2016); elsewhere a project's second check runs once per registration or changed publication.
 * @evidence contracts/performance.md#reuse-equivalent-work A stored result stands for a project until its own inputs change, which is the one-shot check's result for unchanged inputs. A resident check's reported Program files stand in for the topology's post-check listing.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Results, delegations, resident sessions and topologies are held per reached project and released once no cycle reaches it; close awaits every topology's and resident session's closure.
 */
export declare class WorkspaceProjectWatch {
    private readonly options;
    private readonly callbacks;
    private readonly operations;
    private readonly units;
    private reached;
    private closed;
    /**
     * Create an owner with no watched project; the first cycle's hook adds them.
     *
     * @param options The base options every delegated check and watch receives,
     *   and the process pool the watch's resident sessions share.
     * @param callbacks Change requests, errors and terminal topology failures.
     * @param operations The delegated checks, resident session factory and
     *   topology factory; the defaults run real one-shot checks,
     *   `ResidentCheckWatchSession` instances over the shared pool and worker
     *   topologies.
     */
    constructor(options: Pick<RunBuildOptions, "cacheDir" | "checkers" | "singleThreaded"> & {
        residentCheckProcesses?: ResidentCheckProcessPool;
    }, callbacks: WorkspaceProjectWatch.Callbacks, operations?: WorkspaceProjectWatch.Operations);
    /**
     * The delegated-check hook for one watch cycle.
     *
     * @returns A hook that checks a new or changed project and replays the stored
     *   result and delegations of an unchanged one.
     * @evidence contracts/common.md#principled-implementation The shared queue claims each reached config once per cycle, and this owner decides only whether a project's stored result still stands.
     * @evidence contracts/common.md#clear-and-simple-design createWorkspaceProjectChecks owns queueing and output assembly for both lanes; this hook supplies only the per-project check.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A project without a stored result, or marked by its watch, is checked instead of replayed.
     * @evidence contracts/common.md#meaningful-documentation The return description states when a project is checked and when it is replayed.
     * @evidence contracts/portability.md#os-neutral-implementation Configs are the native paths the checks report; the queue resolves the consumer natively.
     * @evidence contracts/performance.md#efficient-algorithms A replay costs one map lookup and one enqueue; only new or changed projects run a check.
     * @evidence contracts/performance.md#reuse-equivalent-work An unchanged project's stored result and delegations stand in for its check.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The hook retains the cycle's claimed configs until the cycle ends; units are released by settle.
     */
    checks(): NonNullable<RunBuildOptions["checkWorkspaceProjects"]>;
    /**
     * Asynchronous delegated-check hook for one watch cycle. Each reached
     * workspace project keeps its own resident watch session across edits so
     * source edits update its Program incrementally instead of cold-starting a
     * one-shot check subprocess.
     *
     * With a resident session, a project without a watch registers one before its
     * check, and every check of a listed project publishes its inputs through it;
     * `settle` then hands the watch the check's Program files and neither
     * publishes nor checks the project again. A refused registration is reported,
     * and the project is checked again with a reload next cycle.
     *
     * @returns An async hook that checks a new or changed project through its
     *   resident session and replays unchanged projects.
     * @evidence contracts/common.md#principled-implementation Shares the cycle-claiming queue with `checks` while running each dirty project through its own resident session with the coalesced watch changes it observed. A new project's watch registers before the session reads its inputs and receives each publication before the read it covers, as the consumer's `runWatch` orders its own topology and build.
     * @evidence contracts/common.md#clear-and-simple-design Reuses `createWorkspaceProjectChecks.async`, `ResidentCheckWatchSession` and `PendingResidentCheckWatchChanges` instead of duplicating residency logic; the session already proves workspace-ownership inputs through `onStaleWatchInputs`.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unregistered or dirty projects always run their real check; a refused registration leaves the project marked for a reload instead of trusting the check; resident sessions close when a project leaves delegation or the watch closes.
     * @evidence contracts/common.md#meaningful-documentation Native prose states resident per-project sessions, registration before a new project's check, refusal handling and unchanged replay.
     * @evidence contracts/portability.md#os-neutral-implementation Native paths and process lifecycles remain owned by `ResidentCheckWatchSession` and `AsyncWatchTopology`.
     * @evidence contracts/performance.md#efficient-algorithms Unchanged projects replay in O(1); dirty projects apply incremental `UpdateProgram` updates in their resident check session and feed `programFiles` to topology refresh. A new project costs one resident check, whose report answers its root project's first membership (a referenced project lists at registration, and again only when the registered directories hold an entry its listing never read), where registering after the check cost a listing, a second plugin resolution and a second Program load, check and lint.
     * @evidence contracts/performance.md#reuse-equivalent-work Retains one resident session and cached result per reached delegated project until its own inputs move or it leaves the delegation graph. The first check's `programFiles` replace the post-check listing only while the topology's membership revision still equals the one the check saw.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Evicted units close both their topology and resident session; `close()` awaits all topologies and sessions, including a topology registered before a check that `close()` interrupted.
     */
    checksAsync(): NonNullable<RunBuildOptions["checkWorkspaceProjectsAsync"]>;
    /**
     * Register, publish and verify the projects this cycle reached, and close the
     * rest. Call after each cycle, before the next one starts.
     *
     * A project whose asynchronous check published through its registered watch
     * has nothing left to publish or verify: its watch takes the check's Program
     * files at the membership revision the check saw, after the cycle's output.
     *
     * A cycle that threw says nothing about which projects the consumer still
     * delegates, so its unreached projects stay watched for the next cycle.
     *
     * @param complete False when the cycle threw before reporting its result.
     * @evidence contracts/common.md#principled-implementation Closing follows the delegations a completed cycle reported; registration precedes the second check so no edit falls between them. A project that registered before its check left no captured inputs and no window to verify.
     * @evidence contracts/common.md#clear-and-simple-design One step per cycle closes, registers, publishes and verifies, in that order, after the consumer's own reconciliation.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A refused registration leaves the project marked for a fresh check instead of trusting its stored result, and an interrupted cycle closes nothing it cannot account for.
     * @evidence contracts/common.md#meaningful-documentation The paragraphs state the calling order, which projects it skips and why a thrown cycle keeps its projects.
     * @evidence contracts/portability.md#os-neutral-implementation Each topology owns native registration; this step passes the reported config and its directory.
     * @evidence contracts/performance.md#efficient-algorithms Work is proportional to the watched projects; only projects checked before their registration, or republished, run a second check.
     * @evidence contracts/performance.md#reuse-equivalent-work Unchanged publications are skipped by key, and an existing topology refreshes instead of being recreated.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Unreached projects of a completed cycle close and release their topology, resident session and result here.
     */
    settle(complete?: boolean): Promise<void>;
    /**
     * Wait until every project topology has delivered its notifications.
     *
     * @evidence contracts/common.md#principled-implementation Idleness is each topology's own delivery barrier, so a settled watch has no undelivered project change.
     * @evidence contracts/common.md#clear-and-simple-design One join over the watched projects' barriers.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No timer stands in for a topology's barrier.
     * @evidence contracts/common.md#meaningful-documentation The summary states what completion means.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The topologies own native delivery.
     * @evidence contracts/performance.md#efficient-algorithms One barrier per watched project, awaited together.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each wait must observe the current deliveries.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The wait holds only the joined promises until they settle.
     */
    whenIdle(): Promise<void>;
    /**
     * Close every project topology and resident session, rejecting with any
     * closing failure.
     *
     * @evidence contracts/common.md#principled-implementation Every topology and resident session closes even when another fails, and each failure is reported.
     * @evidence contracts/common.md#clear-and-simple-design One settled join closes all projects and aggregates the failures.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed closure is rethrown instead of ignored, and later settles or checks register nothing.
     * @evidence contracts/common.md#meaningful-documentation The summary states that both topologies and resident sessions close and that failures reject.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The topologies and resident sessions own native release.
     * @evidence contracts/performance.md#efficient-algorithms One topology close and one resident-session close per watched project, run together.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Closing happens once per watch.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Every unit is released and every topology's worker and resident session is closed.
     */
    close(): Promise<void>;
    private check;
    private checkAsync;
    /**
     * Create a new project's watch and register it before its first check, whose
     * report answers the project's first membership.
     *
     * @returns Whether the watch registered; a refusal is reported here and
     *   leaves the topology for later cycles to publish to.
     */
    private register;
    /** Create a project's watch and attach it to the project. */
    private createTopology;
    private runUnitCheck;
    /** Check a newly watched or republished project again, off the cycle. */
    private verify;
    /**
     * One delegated check's options, recording what it reports.
     *
     * @param config The project's config.
     * @param watched The project, when its registered watch receives the check's
     *   inputs before the check reads them; otherwise they are captured for
     *   `settle` to publish.
     */
    private observe;
    /**
     * A resident check's handlers publishing straight to its project's watch.
     *
     * Each publication completes before the check reads what it covers, as the
     * consumer's own watch publishes (#2012). The session itself merges and
     * proves the workspace-ownership inputs it consulted, and reports a stale one
     * through `onStaleWatchInputs`. Each publication is recorded under the key
     * `publish` compares, so a later cycle republishes only a moved input.
     */
    private publication;
    /** Publish a check's inputs to its project's watch; tell whether they moved. */
    private publish;
    private topologyCallbacks;
    /** Mark a project changed and request a cycle. */
    private changed;
}
export declare namespace WorkspaceProjectWatch {
    /**
     * What the watch reports to the launcher's cycle owner.
     *
     * @evidence contracts/common.md#principled-implementation Change, recoverable error and terminal failure keep the meanings the consumer's own topology callbacks have.
     * @evidence contracts/common.md#clear-and-simple-design Three callbacks map onto the launcher's existing trigger, error report and session retirement.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A lost project watch is reported as terminal instead of being treated as quiet.
     * @evidence contracts/common.md#meaningful-documentation Each member states when it is called.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The signatures perform no native operation.
     * @evidenceExclude contracts/performance.md#efficient-algorithms The signatures choose no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signatures grant no reuse.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The signatures acquire no resource.
     */
    interface Callbacks {
        /**
         * A delegated project changed; run another cycle.
         *
         * @evidence contracts/common.md#principled-implementation Called for a project watch's notification, a stale workspace-ownership input a resident check reported, or a differing second check.
         * @evidence contracts/common.md#clear-and-simple-design The launcher's trigger already coalesces requests into one cycle.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts Every observed change is forwarded; none is dropped as redundant here.
         * @evidence contracts/common.md#meaningful-documentation The summary states the requested action.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The signature performs no native operation.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature chooses no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signature grants no reuse.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The signature acquires no resource.
         */
        onChange(): void;
        /**
         * A delegated project's watch reported or met an error.
         *
         * @param location The config or path the error concerns.
         * @param error The failure.
         * @evidence contracts/common.md#principled-implementation Recoverable topology errors and refused registrations are reported with their location.
         * @evidence contracts/common.md#clear-and-simple-design The launcher prints them as it prints its own topology's errors.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts The original failure is passed through unchanged.
         * @evidence contracts/common.md#meaningful-documentation The parameters state what each argument names.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The signature performs no native operation.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature chooses no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signature grants no reuse.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The signature acquires no resource.
         */
        onError(location: string, error: unknown): void;
        /**
         * A delegated project's watch thread failed for good.
         *
         * @param error The terminal failure.
         * @evidence contracts/common.md#principled-implementation A dead watch thread can no longer stand for its project, so the session must retire as it does for its own topology.
         * @evidence contracts/common.md#clear-and-simple-design The launcher finishes the watch through the same path as its own terminal failure.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts The session does not keep running with an unwatched project.
         * @evidence contracts/common.md#meaningful-documentation The summary states that the failure is terminal.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The signature performs no native operation.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature chooses no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signature grants no reuse.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The signature acquires no resource.
         */
        onFailure(error: unknown): void;
        /**
         * A delegated project's watch can no longer observe some project-input
         * roots.
         *
         * @param roots The roots that became unobserved.
         * @evidence contracts/common.md#principled-implementation An observation loss in a delegated project is reported as the consumer's own topology reports it.
         * @evidence contracts/common.md#clear-and-simple-design The launcher prints it with the same line as its own topology's loss.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts A lost lane is reported instead of left silent.
         * @evidence contracts/common.md#meaningful-documentation The summary states when it is called and the parameter what it names.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The signature performs no native operation.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature chooses no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signature grants no reuse.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The signature acquires no resource.
         */
        onProjectInputWatchUnavailable?(roots: readonly string[]): void;
    }
    /**
     * The delegated checks, resident session factory and topology factory.
     *
     * @evidence contracts/common.md#principled-implementation The defaults are the real one-shot build lanes, resident watch sessions and the worker topology the consumer watch uses.
     * @evidence contracts/common.md#clear-and-simple-design Four operations (`check`, `checkAsync`, `createSession` and `createTopology`) are the owner's only effects, so a unit can supply them through the constructor.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Supplying them replaces no global, filesystem function or environment.
     * @evidence contracts/common.md#meaningful-documentation Each member states its role.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The signatures perform no native operation.
     * @evidenceExclude contracts/performance.md#efficient-algorithms The signatures choose no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The signatures grant no reuse.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The signatures acquire no resource.
     */
    interface Operations {
        /**
         * Check one delegated project inside the cycle.
         *
         * @param options The one-shot check options for the project.
         * @returns The project's check result.
         * @evidence contracts/common.md#principled-implementation The default is the synchronous one-shot build the cycle hook requires.
         * @evidence contracts/common.md#clear-and-simple-design The caller supplies every option; the operation only runs it.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts A failure surfaces as a thrown error or a nonzero status.
         * @evidence contracts/common.md#meaningful-documentation The summary states where it runs.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The build lane owns native spawning.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature chooses no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The owner decides reuse before calling it.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The build lane owns its processes.
         */
        check(options: RunBuildOptions): TtscBuildResult;
        /**
         * Check one newly registered project again, off the cycle.
         *
         * @param options The one-shot check options for the project.
         * @returns The project's check result.
         * @evidence contracts/common.md#principled-implementation The default is the asynchronous one-shot build, so the second check does not block the event loop.
         * @evidence contracts/common.md#clear-and-simple-design The caller supplies every option; the operation only runs it.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts A failure rejects, and the caller reports it as the project's error.
         * @evidence contracts/common.md#meaningful-documentation The summary states when it runs.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The build lane owns native spawning.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature chooses no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The owner decides when a second check is needed.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The build lane owns its processes.
         */
        checkAsync(options: RunBuildOptions): Promise<TtscBuildResult>;
        /**
         * Optional resident session factory per delegated project. When supplied
         * (the default in production watch), `checksAsync` and `verify` run through
         * one long-lived session per delegated project instead of cold one-shot
         * builds.
         *
         * @evidence contracts/common.md#principled-implementation Uses the same `ResidentCheckWatchSession` owner as the consumer watch.
         * @evidence contracts/common.md#clear-and-simple-design Optional factory preserves unit tests that supply only `check`/`checkAsync`.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts Real resident sessions own check sidecars and incremental state.
         * @evidence contracts/common.md#meaningful-documentation Native prose states production default and optionality.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The session owns native spawning.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature chooses no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work One session is retained per delegated project.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources `settle` and `close` close created sessions.
         */
        createSession?(): Pick<ResidentCheckWatchSession, "close" | "run">;
        /**
         * Create one delegated project's watch.
         *
         * @param options The project's topology options.
         * @param callbacks The project's notifications.
         * @returns The project's watch.
         * @evidence contracts/common.md#principled-implementation The default is the worker topology the consumer watch uses, with the project's own config and directory.
         * @evidence contracts/common.md#clear-and-simple-design The owner uses only the topology members it names.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts Notifications reach the owner unchanged.
         * @evidence contracts/common.md#meaningful-documentation The summary states what is created.
         * @evidenceExclude contracts/portability.md#os-neutral-implementation The topology owns native watching.
         * @evidenceExclude contracts/performance.md#efficient-algorithms The signature chooses no algorithm.
         * @evidenceExclude contracts/performance.md#reuse-equivalent-work The owner keeps one topology per watched project.
         * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The owner closes what it creates.
         */
        createTopology(options: WatchTopologyWorkerProtocol.Options, callbacks: WatchTopologyWorkerProtocol.Callbacks): Pick<AsyncWatchTopology, "close" | "membershipRevision" | "refresh" | "setExtraInputs" | "setProjectInputs" | "whenIdle">;
    }
}
