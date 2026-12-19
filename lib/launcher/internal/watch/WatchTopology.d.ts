import fs from "node:fs";
import { createCaseSensitivityObservations } from "../../../internal/pathIdentity/createCaseSensitivityObservations";
import { PluginContentIdentities } from "../../../plugin/internal/source/PluginContentIdentities";
import type { ITtscCompilerTransformation } from "../../../structures/ITtscCompilerTransformation";
import type { ITtscParsedProjectConfig } from "../../../structures/internal/ITtscParsedProjectConfig";
import type { ITtscProjectInputSnapshot } from "../../../structures/internal/ITtscProjectInputSnapshot";
import type { TtscBuildOptions } from "../../../structures/internal/TtscBuildOptions";
import type { WatchInputChange } from "./WatchInputChange";
import { watchDirectory } from "./watchDirectory";
/**
 * Keeps the launcher watch set aligned with the compiler's current program.
 *
 * The default compiler-input reader uses TypeScript-Go's `--listFilesOnly`
 * output for source and declaration membership. An explicit reader supplies the
 * same absolute-path membership and failure contract for each resolved project.
 * Configuration files, project-reference roots, output inference and native
 * filesystem identity remain this topology's responsibility. Response frames
 * are observed once per project refresh at its compiler cwd; that option view
 * serves all project-output queries while the original argv reaches compiler
 * membership. A second observation rejects response changes across membership
 * resolution. Response files join the config reload set; these observations do
 * not pin files or detect a change restored in between.
 *
 * `TTSC_WATCH_DEBUG_INPUTS` reports the named event, observed population
 * deltas, reload decision and every compiler listing it starts. These
 * diagnostics reuse the decision's existing inputs; they perform no extra
 * filesystem observations.
 *
 * @evidence contracts/common.md#principled-implementation The compiler-input operation's membership, published rule inputs and actual content fingerprints qualify notifications; its native default obtains the real compiler list. Post-registration reconciliation compares baselines to recover observed handoff changes, not an atomic guarantee against every transient mutation. Explicit operations preserve native defaults without replacing global filesystem or compiler methods. Project-input attribution: Observed member deltas establish attribution; stale selected names cannot override them, while directory names retain supported population causality and unrelated multiple members remain unnamed.
 * @evidence contracts/common.md#clear-and-simple-design Compiler, plugin and project-input watch populations keep their own baselines and callbacks under one topology owner; small classifiers separate membership, selection and handle replacement. Five distinct operations own directory subscriptions, file subscriptions, immediate reload-directory reads, compiler membership and each decision's case-policy observations; existing callers need no new argument. Project-input attribution: One private reconciliation separates member deltas from immediate resolution-directory digests before choosing a supported event name or an observed single member.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Supported native backends and explicit gap/replacement ownership replace foreign watcher patching; failed observation is reported rather than represented as complete coverage. The constructor manufactures no observations and bypasses no input or content proof; supplied operations retain the existing callback and result contracts. Project-input attribution: Native event names do not manufacture a delta; the current and previous physical membership identify already observed names without filename or fixture exceptions.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain membership authority, plugin fingerprinting, publication races, physical registration and public lifecycle operations following the documentation skill. Parameters identify each supplied operation and native default beside the constructor. Project-input attribution: Native paragraphs explain stale attention, directory causality, accompanying resolution digests and unselected immediate entries.
 * @evidence contracts/portability.md#os-neutral-implementation Native paths use Node APIs and registration uses realpath; compiler/plugin maps preserve lexical aliases and fold only measured insensitive ASCII components. Project inputs use physical identities, while unknown/native Unicode relations remain conservative event candidates rather than identity proof. Registration paths and read options are passed unchanged; compiler-input readers supply absolute membership paths without replacing the topology's native identity policy. Project-input attribution: The supplied filesystem identity transaction establishes selected names and ancestry without an OS-wide case assumption or lexical alias guess.
 *
 * @evidence contracts/performance.md#efficient-algorithms Identity-keyed maps separate membership, baselines and handle registries. Reconciliation delegates config discovery, native compiler listing, filesystem traversal, hashing and backend work. A candidate for selection reuse after membership changes reads the active reload files and compares their owners. Other directory refreshes visit those files even on failure and read bytes when metadata or owners move. A directory refresh uses one reload-file scan. Matching rooted reports compare ordered names and share native paths and ownership sets. Changed-owner and notification lists and a reported-key set hold at most one entry per reload file. Moved owners share one watcher synchronization. The reload-file check starts no additional compiler listing. Construction acquires no observation or handle. Attribution shares ancestor keys within a transaction.
 * @evidence contracts/performance.md#reuse-equivalent-work Current membership, content baselines and live registrations belong to one topology. Compiler-only membership deltas invalidate the Program with execution selection retained. Plugin publication can reuse a matching listing, and a completed build can supply its own Program files, including the root project's first membership. Notifications delivered in one poll iteration share reconciliation in the check phase. Consecutive unrelated project events share one matcher and identity transaction until a scan, callback, compiler event or batch boundary.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Current and pending maps and live subscriptions remain topology-owned without a population cap; compiler listings are replaced by each resolution and hold only its projects; reconciliation attempts obsolete handle retirement. Constructor acquires no handle; directory arrays and attribution deltas are call-local. close invokes supplied close methods but does not await backend closure, and a thrown close can interrupt later map cleanup; retained snapshots remain until the facade is released.
 */
export declare class WatchTopology {
    private readonly options;
    private readonly callbacks;
    private readonly openDirectoryWatch;
    private readonly openFileWatch;
    private readonly readDirectory;
    private readonly getCompilerInputs;
    private readonly observeCaseSensitivity;
    private analysisOnly;
    private closed;
    /**
     * Directories a registration newly covered, by key, whose entries the next
     * post-registration reconciliation inspects (#2016).
     */
    private compilerPostRegistrationDirectories;
    /**
     * The directory watchers before the first registration the pending
     * reconciliation covers, or undefined when none of them heard anything: a
     * build's first report replaces a root project nothing listed.
     */
    private compilerPostRegistrationHeard;
    /**
     * A registration's directories whose inspection waits for the report that
     * re-resolves membership: before it, nothing knows the root project's
     * members, so every source of theirs would look new.
     */
    private awaitedRegistration;
    private compilerPostRegistrationReconciliationScheduled;
    private compilerPostRegistrationSkipUnobservedProjectInputWatchRoots;
    private compilerPostRegistrationReuseListings;
    /**
     * Whether membership re-resolution after a registration waits for a build's
     * report instead of a listing (#2016). A refresh made just before a build
     * registers its watchers before that build reads the directories, so the
     * build's Program already answers what a listing after registration would.
     * The report answers the root project; every other project keeps its listing
     * unless the registration's inspection found an entry its listing never read,
     * and any refresh that lists settles it too.
     */
    private membershipAwaitsReport;
    private directories;
    private directoryWatchers;
    private extraInputs;
    private workspaceEntries;
    private workspaceCursor;
    private workspaceTimer;
    /**
     * What each plugin input held when last observed, by path key: the digest a
     * plugin build keys it on (`pluginInputState`). A notification about an input
     * whose state did not move is not a plugin change.
     */
    private pluginInputStates;
    /**
     * The record store of the latest plugin load that reported the inputs, which
     * proves their states from the plugin cache's records (#1728). Absent before
     * a load reports one, or when it opened none; the states are read then.
     */
    private pluginInputIdentities;
    /**
     * The plugin inputs notifications named since the last decision, by path key,
     * each with the locations noted for it (`notePluginNotification`).
     */
    private pendingPluginNotifications;
    private pluginNotificationsScheduled;
    private pluginAliasRetry;
    private extraWatchers;
    /** The plugin inputs whose directories the last sync already watched. */
    private watchedExtraInputs;
    private compilerFileSnapshots;
    /**
     * The last compiler listing of each project the topology resolved, by its
     * config path, with the arguments it was asked under (`listingQuestion`). A
     * change of plugin inputs reuses it (samchon/ttsc#1741).
     */
    private compilerListings;
    /** The last resolved topology, with the selection and membership behind it. */
    private resolved;
    /**
     * Notifications the current poll iteration delivered, decided together in the
     * check phase (`deferNotification`).
     */
    private pendingNotifications;
    private notificationsScheduled;
    private files;
    /**
     * The current decision's directory case-policy observations, which every
     * identity context the decision creates shares (samchon/ttsc#1742).
     */
    private caseObservations;
    private lexicalIdentities;
    /** Lazily created strict physical identity context shared within one decision. */
    private physicalIdentities;
    private fileWatchers;
    private fixedOutputFiles;
    private observedDirectories;
    /**
     * The directories no other one contains, of the population they were found
     * in. Containment compares path keys, which the same population fixes.
     */
    private outermost;
    private outputFiles;
    private ownWrites;
    private outputs;
    private memberAncestorKeys;
    private trackedIndex;
    private projectInputFingerprints;
    /**
     * The metadata and physical owner each matched project-input file had when
     * its fingerprint was taken, by match key; a named notification re-reads only
     * the files whose metadata moved (samchon/ttsc#1748).
     */
    private projectInputFileSnapshots;
    private projectInputMatches;
    private projectInputNames;
    private readonly declarationSpellings;
    private projectInputGlobKeys;
    private projectInputs;
    private declaredProjectInputs;
    private projectInputRecoveryScheduled;
    private projectInputWatchersReady;
    private projectInputPostRegistrationReconciliationScheduled;
    private projectInputRejectedWatchRoots;
    private projectInputRequiredWatchRoots;
    private projectInputUnobservedWatchRoots;
    private projectInputWatchRoots;
    private projectInputWatchers;
    private projectInputLinkWatchers;
    private projectInputEntryWatchers;
    private projectInputEntryCoverage;
    private readonly projectInputOutputs;
    private reloadFiles;
    /**
     * The file each named selection reload was reported for, by path key: its
     * physical owner and bytes, or absence. A reload naming a directory records
     * nothing, since it stands for its entries. A config that is also a project
     * input is watched by both lanes, and one write reaches each; macOS delivers
     * the recursive project-input notification later than the file's own, often
     * after the reload it announced has started. A lane reporting the file the
     * last reload already named adds nothing that reload does not read.
     */
    private announcedConfigStates;
    /**
     * @param options What to watch.
     * @param callbacks What to tell about it.
     * @param openDirectoryWatch The backend every directory watch goes through:
     *   `watchDirectory`, which chooses the platform's, unless the caller
     *   observes the watch set through another.
     * @param openFileWatch File subscriptions use this owned observer; native
     *   fs.watch by default.
     * @param readDirectory Plugin-source enumeration and immediate
     *   reload-directory fingerprints use this reader; native readdirSync by
     *   default.
     * @param getCompilerInputs Read each resolved project's absolute compiler
     *   membership; the default invokes the native compiler. Readers throw
     *   listing failures and retain ownership of their returned array, which this
     *   topology does not mutate.
     * @param observeCaseSensitivity Create one decision's directory case-policy
     *   observations; the default asks the native filesystem.
     */
    constructor(options: WatchTopologyOptions, callbacks: WatchTopologyCallbacks, openDirectoryWatch?: typeof watchDirectory, openFileWatch?: typeof fs.watch, readDirectory?: typeof fs.readdirSync, getCompilerInputs?: typeof listCompilerInputs, observeCaseSensitivity?: typeof createCaseSensitivityObservations);
    /**
     * Re-resolve compiler inputs and notify when the resolved topology changes,
     * including membership, output/configuration or analysis-mode changes. Errors
     * propagate to the caller; native watcher registration failures are reported
     * through onError while previous coverage remains live.
     *
     * Compiler-only membership changes invalidate the Program. Predicted
     * per-source output changes can accompany that transition. Changes to config
     * and response files, fixed outputs or analysis mode reload selection.
     *
     * A caller whose build just loaded the root project's Program passes that
     * build's reported membership as `programFiles`; the root project then needs
     * no listing of its own (#1865).
     *
     * A caller that starts a build right after this refresh, and reports that
     * build's membership, passes the `"reportFollows"` mode. Membership
     * re-resolution after this refresh's watcher registration then waits for that
     * report instead of listing the whole Program a second time (#2016), and a
     * root project nothing listed yet is not listed at all: the build's report
     * answers its first membership, as tsc's watch reads it from its first
     * Program. Until then, events below the root project wait for that report. A
     * build that completes without a report, such as one whose plugin failed to
     * prepare, leaves the caller to refresh without `programFiles`, which lists.
     * A build that throws passes the `"reportFailed"` mode, which lists only
     * while a registration still waits for a report or the root project was never
     * listed. Either way the next build reads whatever this one missed, so a root
     * project's first listing is its baseline, as the startup listing was, and
     * rebuilds nothing by itself, as tsc's watch starts no build after a failed
     * one until an input changes. Only a member changed since the refresh that
     * left the root waiting, which the build began after, rebuilds as its edit:
     * events below the root waited, so nothing else hears it.
     *
     * A report's `readSince` is a time at or before the build's first read, such
     * as when the caller's membership revision last moved. A member the report
     * adds in a directory no watcher heard rebuilds only when it changed at or
     * after that time, since an earlier edit is one the build read, and then as
     * an edit of that member, since the membership is the build's own; the
     * directories the report registers are inspected for an entry the build never
     * read in place of a second listing. Without it, every such member reloads
     * the Program and every registration lists.
     *
     * @evidence contracts/common.md#principled-implementation The compiler-input operation defines membership and its native default reads the actual compiler list; new coverage is registered before stale coverage retires, and registration reconciliation compares against pre-registration baselines.
     * @evidence contracts/common.md#clear-and-simple-design One refresh delegates compiler population resolution, watcher synchronization and notification classification to separate private owners.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Predicted outputs never subtract from compiler-reported inputs; failed registration cannot claim complete replacement coverage.
     * @evidence contracts/common.md#meaningful-documentation Native prose states notification gating, thrown errors and registration error ownership following the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Compiler processes use explicit argv/env; native APIs own path grammar and backend differences. Lexical membership uses measured component case policy, keeping unknown names and symlink aliases distinct instead of folding all Windows paths.
     * @evidence contracts/performance.md#efficient-algorithms Project/reference configuration discovery, output inference and supplied/native compiler listing precede indexed comparisons. A changed compiler file set with stable selection pays two membership walks, sorts only added and removed paths, and checks the bytes and owners of reload files before reusing selection. That check starts no listing. Fixed output files scale with projects and inferred outputs with compiler inputs. Native path work, Windows outermost-directory selection (directory count times key length, #2013) and extra/project watcher reconciliation retain their delegated costs without a file-count or deadline cap.
     * @evidence contracts/performance.md#reuse-equivalent-work Matching build reports retain healthy project subscriptions. Registration failures and uncovered roots keep the retry path. New compiler files share up to four concurrent readers (#2118). Initial reports classify only edits after the read and preserve independent project baselines. Existing live watchers and unchanged fingerprints are reused by key; one fresh synchronous transaction shares parent case probes across membership, output and directory keys. One current root selection shares response inspection across referenced-project output queries; response observations are checked again after membership and never cached across refreshes. Registration microtasks coalesce gap work, and list again only when a newly covered directory holds a compiler-readable entry no read saw (#2016); a reporting build that follows a refresh re-resolves membership after its registration in place of a second listing, and answers a root project nothing listed in place of a startup listing.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The latest listing retains native paths, fully rooted report spellings and a lazy ownership set per project. Current snapshots prune removed members and synchronization attempts obsolete handle closure, keeping old coverage after incomplete registration. Current/recovery populations and observations have no size cap; supplied close/error callbacks can throw and close does not await backend completion. State remains owner-held until released.
     */
    refresh(notify: boolean, programFiles?: readonly string[], mode?: "reportFailed" | "reportFollows", readSince?: number): void;
    /**
     * Wait until delivered notifications and registration reconciliation finish.
     *
     * A completed build does not imply a quiet topology: its final refresh can
     * queue another decision and another build (#1756). Yield through the check
     * phase before inspecting every scheduled owner so a decision queued by
     * another decision remains part of this barrier. Later filesystem changes
     * belong to a later barrier; this does not freeze the filesystem.
     *
     * @evidence contracts/common.md#principled-implementation A check-phase observation follows delivered events, and every notification, recovery and registration queue must be empty before completion.
     * @evidence contracts/common.md#clear-and-simple-design The topology owns the barrier because it owns every scheduled decision, including retries of moved plugin aliases.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Queue state establishes completion without a quiet-time estimate or an invented filesystem snapshot.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes delivered work from later mutations and explains the post-build queued-decision race.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The barrier observes owned JavaScript queues without a separate native operation.
     * @evidence contracts/performance.md#efficient-algorithms Each check turn inspects five scheduling flags, one optional retry and two map sizes; notification processing retains its owning traversal and native-operation costs.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each call observes current work rather than reusing an earlier completion.
     * @evidence contracts/performance.md#bound-retention-and-release-resources One immediate callback and promise remain live per waiting call; continuous new work can prevent completion and no deadline is imposed.
     */
    whenIdle(): Promise<void>;
    /**
     * @param reuseListings Answer each project's membership with its last listing
     *   under the same arguments instead of asking the compiler again. Only a
     *   refresh whose cause cannot move Program membership passes it.
     * @param programFiles The root project's membership as the build that just
     *   loaded its Program reported it, with the same project, arguments and
     *   argument directory a listing would use. It answers the root project in
     *   place of a second compiler run (#1865); referenced projects still list.
     * @param report.reportFollows A build starts after this refresh and reports
     *   its membership, so re-resolution after this registration waits for it,
     *   and a root project nothing listed yet waits for it too.
     * @param report.listPending List a root project whose first membership still
     *   waits for a report. Only a caller that no report will answer passes it.
     * @param report.readSince When the build behind `programFiles` began, at the
     *   latest.
     * @returns Reported reload-file keys if the refresh checked their contents.
     */
    private refreshCompilerInputs;
    /**
     * Acknowledge only the bytes the compiler watcher just stamped (#2118).
     * Advancing the whole project would swallow unrelated pending edits. Leave a
     * different spelling, a missing file or a new match to its own watcher, which
     * can also reconcile aliases and membership.
     */
    private reportInitialProjectEdit;
    /**
     * Hand one Program-membership transition from the compiler lane to the
     * overlapping project-input lane.
     *
     * Windows can deliver the compiler membership refresh before the recursive
     * project watcher names the same creation. The rebuild scheduled here already
     * consumes the current project bytes, so publishing their strong fingerprints
     * keeps the later parent event from rediscovering the same population delta.
     * Compiler files keep their own content fingerprints at admission, so a
     * delayed named event for the same bytes is quiet on every backend.
     */
    private acknowledgeProjectInputCompilerMembership;
    /**
     * Add Go plugin source trees discovered by the real build lane. Existing
     * input fingerprints retain their baseline; new inputs are captured before
     * the caller builds them, so later notifications can compare that
     * observation. This does not freeze the source tree or prove every transient
     * edit was seen.
     *
     * WARNING (#1728): take each baseline through the reporting load's record
     * store (`identities`), never by reading the sources again. The load proves
     * the same directories from the plugin cache's records a moment later, and a
     * content read here cost every watch session start 0.3-0.6 s for typia's Go
     * module. The store proves only a digest whose metadata still holds and is
     * separable from its reference, so the baseline is the digest a content read
     * would return at this moment.
     *
     * @param inputs Plugin source directories and files the load reported.
     * @param identities The reporting load's record store, if it opened one.
     * @param workspace Actual generated Go workspace evidence when provided. A
     *   source-only publication retains the current workspace observation.
     * @param repairedWorkspaceAnchors Changes observed before recovery admission.
     * @evidence contracts/common.md#principled-implementation Source baselines retain unreported edits. A final workspace publication retains the producer's native observations and reports exact metadata movement through the same plugin change channel.
     * @evidence contracts/common.md#clear-and-simple-design Deduplication, baseline retention and compiler/watch reconciliation remain ordered phases.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The actual plugin source digest applies its owning source-selection and pruning policy; named plugins or fixture output do not replace observed input state.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains baseline timing and why existing inputs are not restamped following the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Native path resolution and canonical backend registration govern source trees; lexical keys preserve declarations and unknown names, folding ASCII only under measured insensitive parents rather than an OS-derived rule.
     * @evidence contracts/performance.md#efficient-algorithms Source reconciliation pays native path and watcher costs and reuses available compiler listings. A final workspace publication traverses its entries once; its settled timer validates at most 256 metadata entries per turn without rehashing SDK contents or opening SDK file watchers.
     * @evidence contracts/performance.md#reuse-equivalent-work Unchanged ordered input sets return immediately; a changed set reuses each project's last compiler listing under the same arguments, since plugin inputs cannot move Program membership; existing inputs reuse their recorded digest until actual notification processing establishes changed consumed state; a new input's digest is the one the load recorded while its metadata holds.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Publications replace input/digest populations and case observations without a population cap. The workspace lane retains one exact metadata list and one unreferenced timer, replaced on final publication and cleared on close. Source watcher shutdown retains its backend's closure semantics.
     */
    setExtraInputs(inputs: readonly string[], identities?: PluginContentIdentities.Store, workspace?: ITtscCompilerTransformation.ISuccess["workspaceInputs"], repairedWorkspaceAnchors?: readonly string[]): void;
    private replaceWorkspaceInputs;
    /** Poll exact metadata in a single off-thread, bounded lane. */
    private scheduleWorkspacePoll;
    /**
     * Reconcile project-rule dependencies, retaining absent files and empty glob
     * populations as live topology.
     *
     * @evidence contracts/common.md#principled-implementation Both lexical declarations and current physical identities remain observable, including missing members and empty globs; republication can update aliased watcher ownership without requiring population movement.
     * @evidence contracts/common.md#clear-and-simple-design Publication normalization, baseline population capture and root synchronization are separate stages, with one retained declaration-owner map.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing inputs are not dropped from observation, and an unavailable safe root is reported rather than widened over a system ancestor.
     * @evidence contracts/common.md#meaningful-documentation Native prose and helper paragraphs explain absent populations, aliases, handoff reconciliation and root ceilings following the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Transaction-owned native case observations and physical identities distinguish resolved aliases; unknown case routes both glob interpretations without merging keys, while canonical registration and separate link-entry observation preserve retargets.
     * @evidence contracts/performance.md#efficient-algorithms Publication normalizes native identities and sorts distinct path lists, then compares snapshots and reconciles alias/watch roots. Changed publications enumerate deduplicated physical glob roots, test applicable patterns with pattern/path/native identity costs and fingerprint selected file bytes or sorted immediate directory entries. Parent/case probes, repeated declaration/root admission and backend work add costs beyond file-pattern visits; payloads and traversal depth are uncapped.
     * @evidence contracts/performance.md#reuse-equivalent-work The watch merges declaration spellings once per kind and indexes their components on the first eligible content event. Matching candidates, ambiguous spellings and reload directories need fresh resolution to reject an unrelated name. Publication and registration handoff discard both caches when they replace declarations. Equal normalized publications reuse content baselines but still reconcile lexical aliases; registration microtasks coalesce equivalent handoff work, and transaction indexes reuse identity and output-overlap decisions within one scan.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The index stores one reference per exact declaration component until the next publication. Publication prunes retired declaration-owner choices and replaces uncapped match/fingerprint populations. Watcher retirement invokes close without awaiting backend completion, and supplied errors can interrupt cleanup. Weak output-overlap keys do not retain old identity transactions; the current declaration snapshot can borrow caller arrays until replaced or the facade is released.
     */
    setProjectInputs(inputs: ITtscProjectInputSnapshot): void;
    /**
     * Invoke close on owned watchers so their backends can retire. Scheduled
     * reconciliation callbacks observe the closed state and retire without
     * creating replacement subscriptions. A thrown close propagates and
     * interrupts remaining cleanup; this void method does not await
     * native/backend shutdown or guarantee event-loop drain.
     *
     * @evidence contracts/common.md#principled-implementation Marking the owner closed before retiring subscriptions prevents queued reconciliations from reopening native handles.
     * @evidence contracts/common.md#clear-and-simple-design One shutdown operation closes and clears each distinct watcher population through a shared helper.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Shutdown invokes actual owned subscription close methods rather than only suppressing output; errors propagate and no backend completion is fabricated.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain event-loop release and queued-work behavior following the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Shared close methods retire both Node handles and macOS registry subscriptions without exposing native handle types.
     * @evidence contracts/performance.md#efficient-algorithms Each successfully reached live map traverses its watcher references and invokes backend-owned close work before clearing. Completed maps make later traversals empty; delegated cleanup costs and a thrown callback are not bounded by reference count alone.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Shutdown decides no equivalence of compilation or fingerprint work.
     *
     * @evidence contracts/performance.md#bound-retention-and-release-resources Close cancels the alias retry before releasing watchers. On successful completion all five watcher maps clear and the lexical transaction is replaced; other queued tasks observe the closed guard. A thrown close can leave later maps retained, and backend closure is not joined. Snapshot/declaration/pending byte state remains until replaced or the facade is released.
     */
    close(): void;
    /** Start fresh native case observations for one synchronous watch decision. */
    private beginLexicalTransaction;
    /**
     * The strict project-input identity context shared across one synchronous
     * decision. Its physical paths are resolved afresh per decision, and its case
     * answers are the decision's (samchon/ttsc#1742, #2113).
     */
    private projectInputIdentities;
    /** Keep lexical alias ownership while sharing this decision's case probes. */
    private pathKey;
    private trackedFilesIndex;
    private syncFileWatchers;
    /**
     * Compare a tracked file with its last observed bytes and physical owner.
     *
     * A named event or observation gap reads the bytes even when time and size
     * stayed still. A broad registration scan reads only a file whose metadata or
     * owner moved, so an unrelated event does not read the whole Program.
     */
    private compilerFileMovement;
    /** A config's physical replacement can change resolution with equal bytes. */
    private compilerMovementReports;
    private syncDirectoryWatchers;
    /** All directory lanes must preserve rename and gap flags through batching. */
    private syncInputDirectories;
    /**
     * Decide a notification in the event loop's check phase, together with every
     * other notification the same poll iteration delivered (samchon/ttsc#1741).
     *
     * One filesystem change usually arrives as several notifications, rename and
     * change or create and modify, and each listed the compiler inputs or
     * rescanned the project inputs again. Identical notifications of one lane,
     * location and path merge, keeping a rename or a gap any of them carried, and
     * the batch refreshes compiler membership once after deciding them all. The
     * refresh therefore starts after every notification it absorbs, and one
     * delivered later schedules another batch.
     */
    private deferNotification;
    /**
     * Whether a named event is a write in ttsc's own build cache for this project
     * (samchon/ttsc#1954).
     *
     * Nothing there is a compiler or project input. ttsc writes clock probes,
     * identity listings, use markers and answers there while it proves plugin
     * sources, and Go writes its objects there while ttsc builds a plugin. Each
     * such write listed the program again or rescanned the project inputs, so a
     * rebuild ended with several listings. A plugin input, a tracked compiler
     * file or a declared project-input file at or below the path is still heard.
     */
    private passesOverOwnWrite;
    /**
     * The directories ttsc owns in this project's build cache, in each spelling
     * an event can name them by: the cache root and a ttsc-dedicated Go build
     * cache. They are resolved for the root the build reports
     * (`setProjectInputs`), or the configured one before that. A cache that
     * cannot be resolved names nothing and is asked again; one that does not
     * exist yet gains its physical spelling once it does.
     */
    private ownWriteDirectories;
    private decideNotifications;
    /**
     * Watch directories that appeared without anything the compiler reads, where
     * the backend does not hear below them already. An entry created before the
     * watch opened announced nothing, so each directory is looked at again.
     *
     * @returns Whether one of them now needs the listing.
     */
    private observeCreatedDirectories;
    /** Whether the root project's first membership still waits for a report. */
    private rootListingPending;
    /**
     * The directories of the current topology no watcher in `watchedBefore`
     * heard, or all of them when nothing heard any.
     */
    private newlyCoveredDirectories;
    /**
     * `wasWatched` for many directories at once: each ancestor's answer is kept,
     * so directories sharing a chain walk it once (#2013).
     */
    private heardBy;
    /**
     * Whether the directories a registration newly covered may hold a compiler
     * input the membership behind the watch never read (#2016). An entry counts
     * when its name is one a watch event for it would list for
     * (`compilerMayReadName`), and the walk enters what the registered watchers
     * hear (`syncDirectoryWatchers` registers recursively on Windows only), so
     * the window admits what the steady watch does (#2065).
     */
    private registrationMayHideInputs;
    /**
     * When the earliest compiler read behind the current membership started, or
     * undefined when some project's membership has no read of a known start
     * behind it (#2018).
     *
     * @param skipPending Leave out a root project whose first membership waits
     *   for a report, which answers it anyway.
     */
    private compilerMembershipReadSince;
    /**
     * Whether a watcher of `watched` heard `directory`: it is one of them, or,
     * under the recursive Windows backend, lies below one.
     */
    private wasWatched;
    /** Decide one merged directory notification of the compiler lane. */
    private decideCompilerDirectoryNotification;
    /**
     * Reconcile tracked compiler files after a newly registered watcher returns.
     *
     * A file or directory watcher can be returned before its backend is ready to
     * deliver the first event. The compiler-file stamps were captured before
     * registration, so one coalesced microtask can recover a change in that
     * handoff window. A real event updates the same stamp first and makes this
     * bounded scan a no-op.
     *
     * Directory watchers own files not present in the current Program, and an
     * entry created in a newly covered directory between the membership read and
     * the registration announced itself to nothing. The directories are inspected
     * for one (`registeredDirectoriesMayHoldInputs`), and only then is membership
     * listed again; a whole listing after every registration cost a second
     * compiler run per project whenever a refresh or a build's report brought a
     * new directory (#2016). While a report is awaited, the inspection waits for
     * it: before it, nothing knows the root project's members.
     *
     * A registration caused only by published plugin inputs answers membership
     * from the last listing as its refresh did: plugin inputs join the watched
     * directories, never the Program, and asking the compiler again for each
     * plugin publication cost a whole-Program listing per publication while a
     * watch started (#1865).
     *
     * @param directories The directories the registration newly covered.
     * @param heardBefore The directory watchers before it, or undefined when
     *   nothing heard the directories' entries.
     */
    private scheduleCompilerPostRegistrationReconciliation;
    /**
     * Narrow a plan's changes to tracked files whose bytes actually moved.
     *
     * A named event checks its file even when time and size stayed still. A gap
     * can hide such a rewrite anywhere under the watched root, so every candidate
     * gets a strong check. Ordinary broad scans still use metadata first.
     */
    private compilerChangesToReport;
    /**
     * Let a selected project input consume its compiler content notification.
     * Both lanes watch a resolveJsonModule file, but its project fingerprint
     * decides the resident update once whichever backend hears the edit first. A
     * missing compiler member instead reconciles Program membership before a
     * stale file-watch notification can schedule a second build.
     */
    private reportCompilerFileChange;
    /**
     * Report a selection reload named by `location` unless the last one reported
     * for it named the same file (`announcedConfigStates`).
     *
     * The file is compared by physical owner and bytes, never by metadata alone:
     * a replacement with the same bytes is a new owner that can move resolution,
     * and a coarse timestamp can hide a second write. A reload that also moved
     * the project-input population is reported regardless, and still records the
     * file it named.
     */
    private reportConfigChange;
    private rearmFileWatchers;
    /**
     * Watch every directory of every plugin input, and report what a directory
     * that appeared below an input already watched holds by now.
     *
     * Each directory has a watcher of its own, and a directory created below a
     * plugin module is heard through its parent's; its own watcher is added only
     * here, when that notification is decided (`decidePluginNotifications`) or
     * the topology refreshes. A file written into it in between reaches no
     * watcher on a platform whose watcher reports a directory's direct entries
     * alone, and a build may have read the directory before the file landed. So
     * once its watcher is registered, each entry it holds is noted as a plugin
     * notification, as `@ttsc/unplugin`'s observer announces a directory it
     * starts watching, and reported when it moved what a build reads. The
     * directories of an input new to this sync are not reported: the load reports
     * its inputs before any build reads them. A POSIX symlink can name bytes that
     * cannot be represented as a string. Scoped native subscriptions keep those
     * paths as buffers and feed the same batched plugin decision.
     */
    private syncExtraWatchers;
    /** Coalesce refused aliases into one owned reconciliation turn. */
    private schedulePluginAliasRetry;
    private syncProjectInputWatchers;
    /**
     * Watch the immediate entries of each directory that observes a declaration
     * no recursive root may cover.
     *
     * Such a directory holds the project, so a recursive watch there would
     * displace the project's own root; a plain directory watch hears only its
     * entries, which is all an exact file or a reload directory can change
     * through. These are not roots: they are never reported as watch roots and
     * never merged with them. A failure is reported as a watch error and leaves
     * the declarations it covered unobserved until the next sync retries it.
     */
    private syncProjectInputEntryWatchers;
    /**
     * Watch the directory that holds a declaration which is itself a link.
     *
     * A recursive watcher cannot report the link being replaced. The backend that
     * keys its handles by path skips an entry it already knows, and the handle it
     * put on the entry followed the link to the target's inode, which unlinking
     * and recreating the link never touches. A plain directory watch has neither
     * property: it reports the entry by name the moment it moves. These are kept
     * apart from the recursive roots because they are not roots — they observe
     * one directory, they are never reported as watch roots, and an ancestor
     * covering them does not make them redundant.
     */
    private syncProjectInputLinkWatchers;
    /** Drop the watcher that just reported a directory replacement. */
    private retireProjectInputWatcher;
    private retainProjectInputWatchRoot;
    /**
     * Retry a failed root on the next reconciliation instead of retiring it for
     * the session.
     *
     * This immediate recovery pass still honors the rejected root so it can
     * install a safe ancestor where one exists. Only the recovery fixpoint
     * reports a genuinely uncovered lane; transient gaps between fallback
     * candidates are not user-visible. The rejection then expires. A later
     * compiler refresh or an unchanged project-input republication can retry the
     * original root, while a permanently failing backend costs at most one
     * attempt per sync.
     */
    private scheduleProjectInputWatcherRecovery;
    /**
     * Reconcile the snapshot-to-watcher handoff after the caller's current turn.
     *
     * A recursive watcher can return before its backend is ready to deliver the
     * first event. The publication baseline is necessarily captured before that
     * watcher exists, so an input materialized synchronously after
     * `setProjectInputs()` would otherwise depend entirely on that startup event.
     * The ordinary fingerprint update makes this scan and a real backend event
     * race safely: whichever arrives first records the new population and the
     * other becomes a no-op.
     */
    private scheduleProjectInputPostRegistrationReconciliation;
    /**
     * Re-resolve declarations after watcher registration.
     *
     * A missing path can become a symlink before the handoff scan. The retained
     * normalized snapshot still names the pre-link spelling in that case, so a
     * scan can find the first target file without installing the physical owner
     * that must observe later target changes.
     */
    private refreshPublishedProjectInputIdentities;
    /** Drop retained owner choices for declarations no longer published. */
    private pruneProjectInputWatchRoots;
    /** Report only newly uncovered project-input roots as an observation loss. */
    private reportUnobservedProjectInputWatchRoots;
    /** Only publication and registration handoff replace declaration spellings. */
    private resetProjectInputDeclarations;
    /**
     * One snapshot holding every spelling of every declaration.
     *
     * Consumers that decide from a population rather than from a single path have
     * to see both, or half of them answer from the file a link pointed at when
     * the snapshot was published while the event they are judging resolved to the
     * file it points at now.
     */
    private projectInputPopulation;
    /**
     * Every spelling of one declaration that has to be anchored separately.
     *
     * The retained snapshot is normalized to physical identities, which is what
     * every comparison needs but not what every watcher needs: a declaration
     * reached through a symlink resolves to its target's directory, so anchoring
     * the normalized form alone watches the bytes and never the link. Retargeting
     * or replacing the link then goes unobserved, even though it is exactly what
     * decides which bytes the declaration names next. Both spellings are planned
     * through the same root selection, so the project-root hoist and the
     * nearest-existing-ancestor boundary still bound each of them, and the active
     * set drops one again whenever they coincide or share an ancestor.
     */
    private projectInputDeclarations;
    private projectInputWatchRoot;
    /**
     * A regular file edited in place must name a component of an exact
     * declaration to affect it. Include ancestors for missing descendants and
     * both spellings for aliases. Only the spellings survive a poll. Physical
     * matches, directory digests and replacements still use fresh observations.
     */
    private unrelatedProjectFile;
    private refreshProjectInputs;
    private collectExplicitProjectInputMatches;
    private collectProjectInputMatches;
    private refreshFromDirectory;
    /**
     * Refresh compiler membership once for every directory a decision asked
     * about. A failed refresh still reports, once each, the reload inputs every
     * requested change names.
     *
     * A replacement can be delivered under only its vanished temporary name,
     * including when its malformed bytes prevent refresh. Reconcile active
     * reload-file snapshots on either outcome, deduplicate failed-refresh
     * recovery against actual reported movement, and preserve the original
     * refresh error after recovery. Batch moved owners through the existing rearm
     * operation before notifying, because a POSIX per-file handle still owns the
     * old inode. Unchanged snapshots stay quiet unless the existing
     * failed-refresh selector explicitly names or cannot find the reload input.
     */
    private refreshFromDirectories;
    /** Consume changed reload baselines and rearm replaced file owners. */
    private reconcileCompilerReloadFiles;
    /**
     * The keys of every member's directory and its ancestors, computed once per
     * membership.
     */
    private memberAncestors;
    private isCompilerOutputDirectory;
    private isCompilerOutput;
    private isProjectInputCompilerOutput;
    /**
     * A caller asking about many directories passes one identity transaction, so
     * each declared input is resolved once rather than once per directory.
     */
    private isProjectInputDirectory;
    private classifyCompilerInput;
    /**
     * Note a notification at `location` against the plugin inputs it may have
     * moved, to be decided once the delivery it came in has reached every
     * listener (`decidePluginNotifications`).
     *
     * A watcher reports more than an edit. Windows reports a directory's entry as
     * changed when only its metadata moved, such as its access time after a build
     * enumerated it, and a notification taken at its word restarted the resident
     * check host for a plugin whose sources nobody edited. An input is decided by
     * what its build reads, which is every one of its source files, so the
     * notifications of one delivery are decided together: an install or a
     * checkout brings hundreds, and each input they name is read once. A location
     * no input covers, such as a directory above one, names every input.
     */
    private notePluginNotification;
    /** Retain one reportable location for an input's pending comparison. */
    private recordPluginNotification;
    /**
     * Report every location noted for a plugin input whose state moved, once
     * each, and record the state it moved to. A notification that moved no input
     * is dropped.
     *
     * Whether a build must rerun and what must be watched are separate questions.
     * A delivery can name a directory created below an input: while it is empty
     * it moves nothing a build reads, yet it needs a watcher of its own before a
     * file lands in it, or on a platform whose watcher reports a directory's
     * direct entries alone that file reaches no watcher. So the watchers are
     * synced first, and what a directory they start watching already holds is
     * noted into this same decision (`syncExtraWatchers`).
     */
    private decidePluginNotifications;
    /**
     * Whether a path is one a plugin build keys on: the plugin input itself, or a
     * path below it outside every directory the build passes over
     * (`pluginSourceCovers`). A write in a plugin module's `node_modules` or
     * `.git` is not one, whatever watcher heard it.
     *
     * Nor is such a directory's own entry. Windows reports every write inside a
     * directory as a change of that directory's entry to a watch on its parent,
     * and nothing of a directory the build passes over, or below it, is a source.
     * An entry of the same name that is a file is one the build reads.
     */
    private isPluginInput;
    private writeDebug;
    private reportProjectInputDecision;
}
type WatchTopologyOptions = Pick<TtscBuildOptions, "binary" | "cacheDir" | "compilerArgsCwd" | "compilerProjectSelections" | "emit" | "env" | "outDir" | "passthrough" | "projectRoot" | "tsconfig"> & {
    cwd: string;
    files: readonly string[];
    pinCompilerProject?: boolean;
};
type WatchTopologyCallbacks = {
    onDebug?(text: string): void;
    onError(location: string, error: unknown): void;
    onInputChange(change: WatchInputChange): void;
    onProjectInputWatchUnavailable?(roots: readonly string[]): void;
    onProjectInputWatchRoots?(roots: readonly string[]): void;
    onTopologyChange(): void;
};
declare function listCompilerInputs(project: ITtscParsedProjectConfig, options: WatchTopologyOptions): string[];
export {};
