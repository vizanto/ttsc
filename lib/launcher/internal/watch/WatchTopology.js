"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WatchTopology = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const outputText_1 = require("../../../compiler/internal/outputText");
const CompilerProjectSelection_1 = require("../../../compiler/internal/project/CompilerProjectSelection");
const readJsoncFile_1 = require("../../../compiler/internal/project/readJsoncFile");
const readProjectConfig_1 = require("../../../compiler/internal/project/readProjectConfig");
const resolveTsgo_1 = require("../../../compiler/internal/resolveTsgo");
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const spawnNative_1 = require("../../../compiler/internal/spawnNative");
const normalizeCompilerEnumValue_1 = require("../../../flags/normalizeCompilerEnumValue");
const readCompilerOptionValues_1 = require("../../../flags/readCompilerOptionValues");
const createCaseSensitivityObservations_1 = require("../../../internal/pathIdentity/createCaseSensitivityObservations");
const createProjectInputPathIdentityContext_1 = require("../../../internal/pathIdentity/createProjectInputPathIdentityContext");
const isProjectInputPathIdentityWithin_1 = require("../../../internal/pathIdentity/isProjectInputPathIdentityWithin");
const resolveFilesystemPath_1 = require("../../../internal/pathIdentity/resolveFilesystemPath");
const resolveProjectInputPath_1 = require("../../../internal/pathIdentity/resolveProjectInputPath");
const pluginInputAliasEntries_1 = require("../../../plugin/internal/load/pluginInputAliasEntries");
const PluginBuildEnvironmentWitness_1 = require("../../../plugin/internal/source/PluginBuildEnvironmentWitness");
const PluginContentIdentities_1 = require("../../../plugin/internal/source/PluginContentIdentities");
const collectPluginSourceDirectories_1 = require("../../../plugin/internal/source/collectPluginSourceDirectories");
const pluginSourceCovers_1 = require("../../../plugin/internal/source/pluginSourceCovers");
const prunesPluginSourceDirectory_1 = require("../../../plugin/internal/source/prunesPluginSourceDirectory");
const resolveSourceBuildCachePaths_1 = require("../../../plugin/internal/source/resolveSourceBuildCachePaths");
const resolveSingleFileOutput_1 = require("../resolveSingleFileOutput");
const CompilerTrackedFilesIndex_1 = require("./CompilerTrackedFilesIndex");
const ProjectInputWatchRules_1 = require("./ProjectInputWatchRules");
const WatchFileSnapshot_1 = require("./WatchFileSnapshot");
const WatchPaths_1 = require("./WatchPaths");
const compilerMayReadName_1 = require("./compilerMayReadName");
const inspectCreatedDirectory_1 = require("./inspectCreatedDirectory");
const literalGlobRoot_1 = require("./literalGlobRoot");
const planCompilerDirectoryWatchEvent_1 = require("./planCompilerDirectoryWatchEvent");
const projectInputActiveWatchDirectories_1 = require("./projectInputActiveWatchDirectories");
const projectInputAvailableWatchDirectory_1 = require("./projectInputAvailableWatchDirectory");
const projectInputCompilerOutputContains_1 = require("./projectInputCompilerOutputContains");
const projectInputEventShouldNotify_1 = require("./projectInputEventShouldNotify");
const projectInputMembershipInvalidatesProgram_1 = require("./projectInputMembershipInvalidatesProgram");
const projectInputReloadEventShouldNotify_1 = require("./projectInputReloadEventShouldNotify");
const projectInputReplacementStrandsWatchers_1 = require("./projectInputReplacementStrandsWatchers");
const projectInputTopologyMayAffect_1 = require("./projectInputTopologyMayAffect");
const registeredDirectoriesMayHoldInputs_1 = require("./registeredDirectoriesMayHoldInputs");
const reloadInputsForFailedTopologyRefresh_1 = require("./reloadInputsForFailedTopologyRefresh");
const syncWatchers_1 = require("./syncWatchers");
const watchDirectory_1 = require("./watchDirectory");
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
class WatchTopology {
    options;
    callbacks;
    openDirectoryWatch;
    openFileWatch;
    readDirectory;
    getCompilerInputs;
    observeCaseSensitivity;
    analysisOnly = false;
    closed = false;
    /**
     * Directories a registration newly covered, by key, whose entries the next
     * post-registration reconciliation inspects (#2016).
     */
    compilerPostRegistrationDirectories = new Map();
    /**
     * The directory watchers before the first registration the pending
     * reconciliation covers, or undefined when none of them heard anything: a
     * build's first report replaces a root project nothing listed.
     */
    compilerPostRegistrationHeard;
    /**
     * A registration's directories whose inspection waits for the report that
     * re-resolves membership: before it, nothing knows the root project's
     * members, so every source of theirs would look new.
     */
    awaitedRegistration;
    compilerPostRegistrationReconciliationScheduled = false;
    compilerPostRegistrationSkipUnobservedProjectInputWatchRoots = true;
    compilerPostRegistrationReuseListings = true;
    /**
     * Whether membership re-resolution after a registration waits for a build's
     * report instead of a listing (#2016). A refresh made just before a build
     * registers its watchers before that build reads the directories, so the
     * build's Program already answers what a listing after registration would.
     * The report answers the root project; every other project keeps its listing
     * unless the registration's inspection found an entry its listing never read,
     * and any refresh that lists settles it too.
     */
    membershipAwaitsReport = false;
    directories = new Map();
    directoryWatchers = new Map();
    extraInputs = [];
    workspaceEntries = [];
    workspaceCursor = 0;
    workspaceTimer;
    /**
     * What each plugin input held when last observed, by path key: the digest a
     * plugin build keys it on (`pluginInputState`). A notification about an input
     * whose state did not move is not a plugin change.
     */
    pluginInputStates = new Map();
    /**
     * The record store of the latest plugin load that reported the inputs, which
     * proves their states from the plugin cache's records (#1728). Absent before
     * a load reports one, or when it opened none; the states are read then.
     */
    pluginInputIdentities;
    /**
     * The plugin inputs notifications named since the last decision, by path key,
     * each with the locations noted for it (`notePluginNotification`).
     */
    pendingPluginNotifications = new Map();
    pluginNotificationsScheduled = false;
    pluginAliasRetry;
    extraWatchers = new Map();
    /** The plugin inputs whose directories the last sync already watched. */
    watchedExtraInputs = new Set();
    compilerFileSnapshots = new Map();
    /**
     * The last compiler listing of each project the topology resolved, by its
     * config path, with the arguments it was asked under (`listingQuestion`). A
     * change of plugin inputs reuses it (samchon/ttsc#1741).
     */
    compilerListings = new Map();
    /** The last resolved topology, with the selection and membership behind it. */
    resolved;
    /**
     * Notifications the current poll iteration delivered, decided together in the
     * check phase (`deferNotification`).
     */
    pendingNotifications = new Map();
    notificationsScheduled = false;
    files = new Map();
    /**
     * The current decision's directory case-policy observations, which every
     * identity context the decision creates shares (samchon/ttsc#1742).
     */
    caseObservations;
    lexicalIdentities;
    /** Lazily created strict physical identity context shared within one decision. */
    physicalIdentities;
    fileWatchers = new Map();
    fixedOutputFiles = new Map();
    observedDirectories = new Map();
    /**
     * The directories no other one contains, of the population they were found
     * in. Containment compares path keys, which the same population fixes.
     */
    outermost;
    outputFiles = new Map();
    ownWrites;
    outputs = new Map();
    memberAncestorKeys;
    trackedIndex;
    projectInputFingerprints = new Map();
    /**
     * The metadata and physical owner each matched project-input file had when
     * its fingerprint was taken, by match key; a named notification re-reads only
     * the files whose metadata moved (samchon/ttsc#1748).
     */
    projectInputFileSnapshots = new Map();
    projectInputMatches = new Map();
    projectInputNames;
    declarationSpellings = new Map();
    projectInputGlobKeys = new Set();
    projectInputs = {
        files: [],
        globs: [],
        reloadDirectories: [],
        reloadFiles: [],
        root: "",
    };
    declaredProjectInputs = {
        files: [],
        globs: [],
        reloadDirectories: [],
        reloadFiles: [],
        root: "",
    };
    projectInputRecoveryScheduled = false;
    projectInputWatchersReady = false;
    projectInputPostRegistrationReconciliationScheduled = false;
    projectInputRejectedWatchRoots = new Set();
    projectInputRequiredWatchRoots = new Map();
    projectInputUnobservedWatchRoots = new Map();
    projectInputWatchRoots = new Map();
    projectInputWatchers = new Map();
    projectInputLinkWatchers = new Map();
    projectInputEntryWatchers = new Map();
    projectInputEntryCoverage = new Map();
    projectInputOutputs = new WeakMap();
    reloadFiles = new Map();
    /**
     * The file each named selection reload was reported for, by path key: its
     * physical owner and bytes, or absence. A reload naming a directory records
     * nothing, since it stands for its entries. A config that is also a project
     * input is watched by both lanes, and one write reaches each; macOS delivers
     * the recursive project-input notification later than the file's own, often
     * after the reload it announced has started. A lane reporting the file the
     * last reload already named adds nothing that reload does not read.
     */
    announcedConfigStates = new Map();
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
    constructor(options, callbacks, openDirectoryWatch = watchDirectory_1.watchDirectory, openFileWatch = node_fs_1.default.watch, readDirectory = node_fs_1.default.readdirSync, getCompilerInputs = listCompilerInputs, observeCaseSensitivity = createCaseSensitivityObservations_1.createCaseSensitivityObservations) {
        this.options = options;
        this.callbacks = callbacks;
        this.openDirectoryWatch = openDirectoryWatch;
        this.openFileWatch = openFileWatch;
        this.readDirectory = readDirectory;
        this.getCompilerInputs = getCompilerInputs;
        this.observeCaseSensitivity = observeCaseSensitivity;
        this.beginLexicalTransaction();
    }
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
    refresh(notify, programFiles, mode, readSince) {
        if (mode === "reportFailed" &&
            !this.membershipAwaitsReport &&
            !this.rootListingPending())
            return;
        this.refreshCompilerInputs(notify, false, false, programFiles, {
            listPending: mode !== "reportFollows",
            readSince,
            reportFollows: mode === "reportFollows",
        });
    }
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
    async whenIdle() {
        do {
            await new Promise((resolve) => setImmediate(resolve));
        } while (!this.closed &&
            (this.notificationsScheduled ||
                this.pluginNotificationsScheduled ||
                this.pluginAliasRetry !== undefined ||
                this.compilerPostRegistrationReconciliationScheduled ||
                this.projectInputRecoveryScheduled ||
                this.projectInputPostRegistrationReconciliationScheduled ||
                this.pendingNotifications.size !== 0 ||
                this.pendingPluginNotifications.size !== 0));
    }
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
    refreshCompilerInputs(notify, skipUnobservedProjectInputWatchRoots, reuseListings = false, programFiles, report = {}) {
        const reportFollows = report.reportFollows === true;
        this.beginLexicalTransaction();
        const listings = new Map();
        // The host can report slash paths where --listFilesOnly and native
        // notifications use backslashes. Compare the same spelling for topology
        // reuse and listing ownership without folding case (#2118).
        let reported = programFiles === undefined || programFiles.length === 0
            ? undefined
            : programFiles;
        const built = reported !== undefined;
        let rootProject = true;
        // Whether the report answers a root project nothing listed: its first
        // membership, which the build that read it needs no rebuild for.
        let firstReport = false;
        // Whether a listing answers a root project nothing listed or reported,
        // after a build that threw or completed without a report: its first
        // membership is the baseline a startup listing was, not a change, and the
        // next build reads whatever that one missed. A member changed after that build began is an
        // edit nothing heard while the root waited, so it rebuilds; the build
        // began after the refresh that left the root waiting (`pendingSince`).
        let firstListing = false;
        let firstListingSince;
        let moved = false;
        // Whether a project the report does not cover listed other inputs than
        // before: the build that reported never compiled those.
        let referencedMoved = false;
        const next = resolveWatchTopology(this.options, this.lexicalIdentities, (project, options) => {
            const question = listingQuestion(project, options);
            const last = this.compilerListings.get(project.path);
            const selection = JSON.stringify(project);
            // Resolved root first, so a referenced project sees whether any config
            // before it moved. A build can report before that config's event.
            moved ||= last?.selection !== selection;
            const root = reported;
            reported = undefined;
            const isRoot = rootProject;
            rootProject = false;
            if (root !== undefined && last?.pending === true)
                firstReport = true;
            // The root project of a refresh a reporting build follows waits for
            // that report when nothing listed it yet, and keeps waiting through
            // every refresh no report or listing caller asked for: the report
            // answers what the events meanwhile could have moved.
            const pending = isRoot &&
                root === undefined &&
                ((last === undefined && reportFollows) ||
                    (last?.pending === true && report.listPending !== true));
            if (pending) {
                listings.set(project.path, {
                    inputs: [],
                    pending: true,
                    pendingSince: last?.pendingSince ?? Date.now(),
                    question,
                    selection,
                    stale: false,
                });
                return [];
            }
            // A build's report answers for the root project. A referenced project
            // keeps its listing until one of its own files or its selection moved:
            // a created or deleted file reaches the refresh its own event starts
            // (samchon/ttsc#1974), and one created before the registration reaches
            // the registration's inspection.
            const reuse = last?.question === question &&
                last.pending !== true &&
                (reuseListings || (built && !moved && !last.stale));
            if (process.env.TTSC_WATCH_DEBUG_INPUTS &&
                (root !== undefined || !reuse))
                this.writeDebug(root !== undefined
                    ? `[ttsc:debug] compiler membership reported ${JSON.stringify({ project: project.path, files: root.length })}\n`
                    : `[ttsc:debug] compiler listing ${JSON.stringify(project.path)}\n`);
            const listed = root === undefined && !reuse;
            const first = listed && isRoot && last?.pending === true;
            if (first) {
                firstListing = true;
                firstListingSince = last.pendingSince;
            }
            const since = root !== undefined
                ? (report.readSince ?? last?.since)
                : listed
                    ? Date.now()
                    : last?.since;
            // Reuse native spellings only for an identical, fully rooted report.
            // A drive-relative or current-drive path can resolve differently on
            // the next build. Snapshot the caller's array before retaining it.
            let spellings;
            let inputs;
            if (root !== undefined) {
                if (last?.spellings !== undefined &&
                    arraysEqual(last.spellings, root)) {
                    inputs = last.inputs;
                }
                else {
                    inputs = root.map((file) => node_path_1.default.resolve(file));
                    if (arraysEqual(root, inputs))
                        spellings = inputs;
                    else if (root.every((file) => node_path_1.default.sep === "/"
                        ? node_path_1.default.isAbsolute(file)
                        : /^[a-z]:[\\/]/i.test(file)))
                        spellings = root.slice();
                }
            }
            else if (reuse)
                inputs = last.inputs;
            else
                inputs = this.getCompilerInputs(project, options).slice();
            // A native listing after registration can confirm the same membership
            // without repeating the compiler's original slash spelling.
            if (last !== undefined &&
                (inputs === last.inputs || arraysEqual(last.inputs, inputs))) {
                inputs = last.inputs;
                spellings ??= last.spellings;
            }
            else if (listed && !first)
                referencedMoved = true;
            listings.set(project.path, {
                inputs,
                spellings,
                inputSet: inputs === last?.inputs ? last.inputSet : undefined,
                question,
                selection,
                ...(since === undefined ? {} : { since }),
                stale: reuse && root === undefined && last.stale,
            });
            return inputs;
        }, 
        // Only a build's own report may keep the last topology. Every path key in
        // it stands on the case policy of a directory that holds a program file,
        // and a policy changes only while its directory is empty (#1742), so the
        // same membership under the same selection resolves to the same keys.
        built ? this.resolved : undefined);
        const sameTopology = this.resolved === next;
        this.resolved = next;
        this.compilerListings = listings;
        // Every project was just listed or answered by a report read after the
        // registration, so no re-resolution waits any longer, unless the root
        // project still waits for its first report.
        const rootPending = [...listings.values()][0]?.pending === true;
        const awaitedRegistration = this.awaitedRegistration;
        if (!reuseListings && !rootPending) {
            this.membershipAwaitsReport = false;
            this.awaitedRegistration = undefined;
        }
        const selectionChanged = this.analysisOnly !== next.analysisOnly ||
            !WatchPaths_1.WatchPaths.mapsEqual(this.reloadFiles, next.reloadFiles) ||
            !WatchPaths_1.WatchPaths.mapsEqual(this.fixedOutputFiles, next.fixedOutputFiles) ||
            !WatchPaths_1.WatchPaths.mapsEqual(this.outputs, next.outputs);
        const filesChanged = !WatchPaths_1.WatchPaths.mapsEqual(this.files, next.files);
        // Per-source output paths can move with compiler membership. Only fixed
        // output paths and directories qualify selection independently here.
        const compilerProgramMembershipChange = filesChanged && !selectionChanged
            ? compilerMembershipChange(this.files, next.files)
            : [];
        // Initial membership schedules no rebuild to consume the project inputs.
        // Acknowledging it would overwrite edits still queued on their watcher.
        // Classify only the members edited during the read below (#2118).
        const reportSince = listings.values().next().value?.since;
        const initialMembership = !referencedMoved &&
            !selectionChanged &&
            (firstListing || (firstReport && reportSince !== undefined));
        const projectInputProgramOverlap = initialMembership
            ? []
            : projectInputCompilerMembershipChange(this.projectInputs, compilerProgramMembershipChange, this.projectInputIdentities());
        const projectInputProgramChange = projectInputProgramOverlap.length !== 0 &&
            projectInputProgramOverlap.length ===
                compilerProgramMembershipChange.length
            ? projectInputProgramOverlap
            : undefined;
        const changed = selectionChanged ||
            filesChanged ||
            !WatchPaths_1.WatchPaths.mapsEqual(this.directories, next.directories) ||
            !WatchPaths_1.WatchPaths.mapsEqual(this.outputFiles, next.outputFiles);
        if (notify && changed && process.env.TTSC_WATCH_DEBUG_INPUTS) {
            const added = [...next.files.keys()].filter((key) => !this.files.has(key));
            const removed = [...this.files.keys()].filter((key) => !next.files.has(key));
            this.writeDebug(`[ttsc:debug] compiler topology changed ${JSON.stringify({
                added: added.length,
                removed: removed.length,
                sample: [...added.slice(0, 3), ...removed.slice(0, 3)],
            })}\n`);
        }
        const previousFiles = this.files;
        this.analysisOnly = next.analysisOnly;
        this.files = next.files;
        // Stamp the tracked set as it is resolved, so the first event that cannot
        // name what changed compares against the state the compiler just saw rather
        // than against nothing, which would make it nominate everything once.
        const addedChangedAt = new Map();
        if (previousFiles !== next.files ||
            this.compilerFileSnapshots.size !== next.files.size) {
            for (const key of this.compilerFileSnapshots.keys()) {
                if (!next.files.has(key))
                    this.compilerFileSnapshots.delete(key);
            }
            // When each file a report added last changed, to tell an edit its build
            // read from one after it.
            // Never restamp a retained member. Its previous bytes must still
            // distinguish a pending edit when an unnamed notification arrives.
            const added = [];
            for (const entry of next.files)
                if (!this.compilerFileSnapshots.has(entry[0]))
                    added.push(entry);
            WatchFileSnapshot_1.WatchFileSnapshot.seed(added, this.compilerFileSnapshots, built || firstListing ? addedChangedAt : undefined);
        }
        const heardDirectories = this.directories;
        this.directories = next.directories;
        this.fixedOutputFiles = next.fixedOutputFiles;
        this.outputFiles = next.outputFiles;
        this.outputs = next.outputs;
        this.reloadFiles = next.reloadFiles;
        const projectInputProgramReload = projectInputProgramOverlap.length === 0
            ? false
            : this.acknowledgeProjectInputCompilerMembership(projectInputProgramOverlap);
        const watchedBefore = new Map(this.directoryWatchers);
        const fileWatcherRegistered = this.syncFileWatchers();
        const directoryWatcherRegistered = this.syncDirectoryWatchers();
        this.syncExtraWatchers();
        // Only a matching Program report can reuse the resolved topology.
        // Publications and admitted project events reconcile their own roots.
        // A failed registration or backend error still needs the next retry.
        if (!sameTopology || !this.projectInputWatchersReady)
            this.syncProjectInputWatchers(skipUnobservedProjectInputWatchRoots);
        // The report that re-resolves membership inspects what the registration
        // it answers covered; a listing in its place read those directories.
        const inspectAwaited = built &&
            awaitedRegistration !== undefined &&
            !this.membershipAwaitsReport;
        if (fileWatcherRegistered ||
            directoryWatcherRegistered ||
            firstReport ||
            inspectAwaited) {
            // The build that follows reads the directories after this registration,
            // so its report re-resolves membership in place of a second listing.
            if (directoryWatcherRegistered && reportFollows)
                this.membershipAwaitsReport = true;
            if (inspectAwaited && !firstReport)
                this.scheduleCompilerPostRegistrationReconciliation(awaitedRegistration.directories, awaitedRegistration.heard, skipUnobservedProjectInputWatchRoots, reuseListings);
            // Nothing heard the directories of a first report: events below the
            // root project waited for it.
            this.scheduleCompilerPostRegistrationReconciliation(directoryWatcherRegistered || firstReport
                ? this.newlyCoveredDirectories(firstReport ? undefined : watchedBefore)
                : new Map(), firstReport ? undefined : watchedBefore, skipUnobservedProjectInputWatchRoots, reuseListings);
        }
        let reportedReloads;
        // A report is the membership the build itself compiled, so a member it
        // adds needs no rebuild unless an edit after the build read it reached no
        // watcher: the member lies in a directory nothing heard and changed at or
        // after the build began (#2016). That edit moved the member's text, not the
        // membership, so it rebuilds as the edit tsc's watch would have heard
        // rather than reloading the Program. A first report's directories were
        // heard by nothing. A referenced project listed anew is not that build's,
        // so its move still rebuilds, and so does a selection or project-input
        // change, except on a first report, which the build read as it is. Without
        // the build's start, no unheard member can be told from an edit.
        const heard = firstReport ? undefined : this.heardBy(heardDirectories);
        const unheard = compilerProgramMembershipChange.filter((file) => next.files.has(this.pathKey(file)) &&
            heard?.(node_path_1.default.dirname(file)) !== true);
        const ownMembership = built &&
            !referencedMoved &&
            !selectionChanged &&
            (firstReport || projectInputProgramOverlap.length === 0) &&
            (reportSince !== undefined || unheard.length === 0);
        if (notify && changed) {
            if (compilerProgramMembershipChange.length !== 0) {
                // The list can arrive ahead of the config or response-file event.
                // Unchanged paths and metadata alone cannot authorize selection reuse.
                reportedReloads = this.reconcileCompilerReloadFiles(true);
                if (reportedReloads.size !== 0)
                    return reportedReloads;
            }
            if (initialMembership || ownMembership) {
                // A listing after a failed build also covers edits the existing
                // directory watchers could not attribute while membership was pending.
                const since = firstListing ? firstListingSince : reportSince;
                const editedAfterRead = (firstListing ? compilerProgramMembershipChange : unheard).filter((file) => {
                    const key = this.pathKey(file);
                    return ((!firstListing || next.files.has(key)) &&
                        (since === undefined ||
                            !(0, planCompilerDirectoryWatchEvent_1.changedBeforeRead)(addedChangedAt.get(key), since)));
                });
                const projectEdits = new Set(initialMembership
                    ? projectInputCompilerMembershipChange(this.projectInputs, editedAfterRead, this.projectInputIdentities())
                    : projectInputProgramOverlap);
                for (const file of editedAfterRead) {
                    if (projectEdits.has(file))
                        this.reportInitialProjectEdit(file);
                    else
                        this.callbacks.onInputChange({ kind: "compiler", path: file });
                }
            }
            else if (projectInputProgramChange !== undefined) {
                const changedPath = projectInputProgramChange.length === 1
                    ? projectInputProgramChange[0]
                    : undefined;
                this.callbacks.onInputChange(projectInputProgramReload
                    ? { kind: "config", path: changedPath }
                    : {
                        invalidate: true,
                        kind: "project",
                        path: changedPath,
                    });
            }
            else if (compilerProgramMembershipChange.length !== 0 &&
                projectInputProgramOverlap.length === 0) {
                this.callbacks.onInputChange({
                    invalidate: true,
                    kind: "compiler",
                    ...(compilerProgramMembershipChange.length === 1
                        ? { path: compilerProgramMembershipChange[0] }
                        : {}),
                });
            }
            else {
                this.callbacks.onTopologyChange();
            }
        }
        return reportedReloads;
    }
    /**
     * Acknowledge only the bytes the compiler watcher just stamped (#2118).
     * Advancing the whole project would swallow unrelated pending edits. Leave a
     * different spelling, a missing file or a new match to its own watcher, which
     * can also reconcile aliases and membership.
     */
    reportInitialProjectEdit(file) {
        const identities = this.projectInputIdentities();
        const key = identities.resolve(file).key;
        const stamp = this.compilerFileSnapshots.get(this.pathKey(file));
        if (stamp?.fingerprint &&
            this.projectInputMatches.get(key) === file &&
            this.projectInputFileSnapshots.has(key) &&
            this.projectInputFingerprints.get(key) !== stamp.fingerprint) {
            const population = this.projectInputPopulation();
            const reload = (0, projectInputReloadEventShouldNotify_1.projectInputReloadEventShouldNotify)({
                changed: file,
                changedInputs: [file],
                globs: population.globs,
                reloadDirectories: population.reloadDirectories,
                reloadFiles: population.reloadFiles ?? [],
            }, identities);
            this.projectInputFingerprints.set(key, stamp.fingerprint);
            this.projectInputFileSnapshots.set(key, stamp);
            if (reload) {
                this.reportConfigChange(file);
                return;
            }
        }
        this.callbacks.onInputChange({ kind: "project", path: file });
    }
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
    acknowledgeProjectInputCompilerMembership(changed) {
        const { matches, globKeys } = this.collectProjectInputMatches();
        const { fingerprints, snapshots } = fingerprintProjectInputMatches(matches, this.readDirectory);
        const { changedInputs } = projectInputDelta({
            next: matches,
            nextFingerprints: fingerprints,
            previous: this.projectInputMatches,
            previousFingerprints: this.projectInputFingerprints,
        });
        const population = this.projectInputPopulation();
        const causedBy = projectInputCompilerMembershipProjectChanges(changed, population.globs, this.projectInputIdentities());
        const reloadInput = {
            causedBy,
            changed: causedBy.length === 1 ? causedBy[0] : undefined,
            changedInputs,
            globs: population.globs,
            reloadDirectories: population.reloadDirectories,
            reloadFiles: population.reloadFiles ?? [],
        };
        const reload = (0, projectInputReloadEventShouldNotify_1.projectInputReloadEventShouldNotify)(reloadInput, this.projectInputIdentities());
        this.reportProjectInputDecision({
            source: "compiler-membership",
            ...reloadInput,
            reload,
        });
        // The callback below consumes the complete population observed by this
        // scan. Crucially, reload classification runs against the old baseline
        // first, so a concurrent selection delta becomes one cold transition
        // instead of disappearing behind the warm compiler-membership handoff.
        this.projectInputMatches = matches;
        this.projectInputGlobKeys = globKeys;
        this.projectInputFingerprints = fingerprints;
        this.projectInputFileSnapshots = snapshots;
        return reload;
    }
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
    setExtraInputs(inputs, identities, workspace, repairedWorkspaceAnchors) {
        this.beginLexicalTransaction();
        // The latest load's store also serves later notifications; its references
        // only grow older, which can make fewer stamps separable but never more.
        this.pluginInputIdentities = identities;
        if (workspace !== undefined) {
            this.replaceWorkspaceInputs(workspace);
            for (const anchor of repairedWorkspaceAnchors ?? []) {
                if (Object.hasOwn(workspace, anchor))
                    this.callbacks.onInputChange({ kind: "plugin", path: anchor });
            }
        }
        const next = uniqueExistingPaths(inputs, this.lexicalIdentities);
        if (arraysEqual(this.extraInputs, next))
            return;
        this.extraInputs = next;
        // The load reports its inputs before any build reads them, so the state
        // recorded here precedes every read, and an edit after it moves the state.
        // An input already tracked keeps its baseline: restamping it would absorb
        // a change nobody reported.
        const states = new Map();
        for (const input of next) {
            const key = this.pathKey(input);
            states.set(key, this.pluginInputStates.get(key) ??
                pluginInputState(input, this.pluginInputIdentities));
        }
        this.pluginInputStates = states;
        // Plugin inputs join their own watch lane. They cannot move Program
        // membership, so the compiler's last answer stands. A load reports up to
        // three different sets, and asking again for each spawned tsgo three times
        // per load (samchon/ttsc#1741). A membership change meanwhile reaches the
        // refresh its own notification starts, which lists again.
        this.refreshCompilerInputs(false, false, true);
    }
    replaceWorkspaceInputs(workspace) {
        clearTimeout(this.workspaceTimer);
        this.workspaceTimer = undefined;
        this.workspaceCursor = 0;
        const entries = [];
        const seen = new Map();
        for (const [anchor, group] of Object.entries(workspace)) {
            for (const [key, signature] of group.entries) {
                if (PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.pathOf(key) === undefined ||
                    seen.get(key) === signature)
                    continue;
                entries.push({ anchor, witness: [key, signature] });
                seen.set(key, signature);
            }
        }
        this.workspaceEntries = entries;
        this.scheduleWorkspacePoll();
    }
    /** Poll exact metadata in a single off-thread, bounded lane. */
    scheduleWorkspacePoll() {
        if (this.closed || this.workspaceEntries.length === 0)
            return;
        this.workspaceTimer = setTimeout(() => {
            this.workspaceTimer = undefined;
            if (this.closed)
                return;
            const end = this.workspaceCursor + 256;
            const batch = this.workspaceEntries.slice(this.workspaceCursor, end);
            const readings = PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.retryBaseline(batch.map((entry) => entry.witness));
            this.workspaceCursor = end >= this.workspaceEntries.length ? 0 : end;
            const changed = new Set();
            for (const [index, entry] of batch.entries()) {
                const signature = readings[index][1];
                if (signature === entry.witness[1])
                    continue;
                entry.witness[1] = signature;
                changed.add(entry.anchor);
            }
            this.scheduleWorkspacePoll();
            for (const anchor of changed)
                this.callbacks.onInputChange({ kind: "plugin", path: anchor });
        }, 200).unref();
    }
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
    setProjectInputs(inputs) {
        this.beginLexicalTransaction();
        const next = normalizeProjectInputSnapshot(inputs, this.projectInputIdentities());
        // The declared spellings are recorded even when the normalized snapshot did
        // not move, because a republication can carry a new alias for identities
        // that already matched, and anchoring the spelling that was retired would
        // leave the live one unwatched.
        this.declaredProjectInputs =
            inputs.declared === undefined
                ? inputs
                : { ...inputs.declared, root: inputs.root };
        this.resetProjectInputDeclarations();
        if (projectInputSnapshotsEqual(this.projectInputs, next, this.projectInputIdentities())) {
            this.syncProjectInputWatchers();
            return;
        }
        this.projectInputs = next;
        this.projectInputRejectedWatchRoots.clear();
        this.pruneProjectInputWatchRoots([
            next,
            inputs,
            { ...(inputs.declared ?? inputs), root: inputs.root },
        ]);
        const initial = this.collectProjectInputMatches();
        this.projectInputMatches = initial.matches;
        this.projectInputGlobKeys = initial.globKeys;
        const baseline = fingerprintProjectInputMatches(this.projectInputMatches, this.readDirectory);
        this.projectInputFingerprints = baseline.fingerprints;
        this.projectInputFileSnapshots = baseline.snapshots;
        this.syncProjectInputWatchers();
    }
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
    close() {
        this.closed = true;
        clearTimeout(this.workspaceTimer);
        this.workspaceTimer = undefined;
        this.workspaceEntries = [];
        if (this.pluginAliasRetry !== undefined) {
            clearImmediate(this.pluginAliasRetry.immediate);
            this.pluginAliasRetry = undefined;
        }
        closeWatchers(this.fileWatchers);
        closeWatchers(this.directoryWatchers);
        closeWatchers(this.extraWatchers);
        closeWatchers(this.projectInputWatchers);
        closeWatchers(this.projectInputLinkWatchers);
        closeWatchers(this.projectInputEntryWatchers);
        this.beginLexicalTransaction();
    }
    /** Start fresh native case observations for one synchronous watch decision. */
    beginLexicalTransaction() {
        this.caseObservations = this.observeCaseSensitivity();
        this.lexicalIdentities = (0, createProjectInputPathIdentityContext_1.createProjectInputPathIdentityContext)({
            caseSensitive: this.caseObservations,
            throwOnRealpathError: false,
        });
        this.physicalIdentities = undefined;
    }
    /**
     * The strict project-input identity context shared across one synchronous
     * decision. Its physical paths are resolved afresh per decision, and its case
     * answers are the decision's (samchon/ttsc#1742, #2113).
     */
    projectInputIdentities() {
        return (this.physicalIdentities ??= (0, createProjectInputPathIdentityContext_1.createProjectInputPathIdentityContext)({
            caseSensitive: this.caseObservations,
        }));
    }
    /** Keep lexical alias ownership while sharing this decision's case probes. */
    pathKey(location) {
        return WatchPaths_1.WatchPaths.pathKey(location, this.lexicalIdentities);
    }
    trackedFilesIndex() {
        if (this.trackedIndex?.files !== this.files) {
            this.trackedIndex = {
                files: this.files,
                index: CompilerTrackedFilesIndex_1.CompilerTrackedFilesIndex.create(this.files),
            };
        }
        return this.trackedIndex.index;
    }
    syncFileWatchers(skipMissing = false) {
        if (process.platform === "win32" && this.fileWatchers.size === 0) {
            return false;
        }
        const created = [];
        const files = process.platform === "win32"
            ? new Map()
            : skipMissing
                ? new Map([...this.files].filter(([, location]) => node_fs_1.default.existsSync(location)))
                : this.files;
        (0, syncWatchers_1.syncWatchers)(this.fileWatchers, files, (location, key) => {
            const watcher = this.openFileWatch(watcherRegistrationPath(location), { persistent: true }, () => {
                this.beginLexicalTransaction();
                // A per-file watcher fires on any filesystem attention its target
                // receives, and it carries no filename to distinguish an edit from
                // a touch. It answers the same question the unnamed directory event
                // answers, so it answers it the same way: from the bytes.
                const movement = this.compilerFileMovement(location, true);
                if (movement.owner)
                    this.rearmFileWatchers([location], true);
                if (!this.compilerMovementReports(location, movement))
                    return;
                this.reportCompilerFileChange(location);
            });
            created.push(key);
            return watcher;
        }, (location, error) => this.callbacks.onError(location, error), () => this.closed === false);
        return created.some((key) => this.fileWatchers.has(key));
    }
    /**
     * Compare a tracked file with its last observed bytes and physical owner.
     *
     * A named event or observation gap reads the bytes even when time and size
     * stayed still. A broad registration scan reads only a file whose metadata or
     * owner moved, so an unrelated event does not read the whole Program.
     */
    compilerFileMovement(location, strong = false) {
        const key = this.pathKey(location);
        const previous = this.compilerFileSnapshots.get(key);
        if (!strong && previous !== undefined) {
            const metadata = WatchFileSnapshot_1.WatchFileSnapshot.stamp(WatchFileSnapshot_1.WatchFileSnapshot.stat(location), "");
            if (previous.content === metadata.content &&
                previous.owner === metadata.owner)
                return { content: false, owner: false };
        }
        const read = WatchFileSnapshot_1.WatchFileSnapshot.read(location);
        const snapshot = WatchFileSnapshot_1.WatchFileSnapshot.stamp(read.stats, read.fingerprint);
        this.compilerFileSnapshots.set(key, snapshot);
        return {
            content: previous === undefined
                ? snapshot.fingerprint !== ""
                : previous.fingerprint !== snapshot.fingerprint,
            owner: previous?.owner !== snapshot.owner,
        };
    }
    /** A config's physical replacement can change resolution with equal bytes. */
    compilerMovementReports(location, movement) {
        return (movement.content ||
            (movement.owner && this.classifyCompilerInput(location) === "config"));
    }
    syncDirectoryWatchers() {
        let desired;
        if (process.platform === "win32" &&
            this.observedDirectories.size === 0 &&
            this.outermost?.source === this.directories) {
            desired = this.outermost.desired;
        }
        else {
            const next = new Map(this.directories);
            if (this.observedDirectories.size !== 0) {
                const identities = this.projectInputIdentities();
                for (const [key, location] of this.observedDirectories) {
                    if (WatchPaths_1.WatchPaths.isDirectory(location) === false ||
                        this.isCompilerOutputDirectory(location) ||
                        this.isProjectInputDirectory(location, identities)) {
                        this.observedDirectories.delete(key);
                        continue;
                    }
                    next.set(key, location);
                }
            }
            if (process.platform === "win32") {
                const population = [...next.keys()].join("\0");
                const source = this.observedDirectories.size === 0 ? this.directories : undefined;
                if (this.outermost?.population === population) {
                    for (const key of [...next.keys()])
                        if (!this.outermost.keys.has(key))
                            next.delete(key);
                    this.outermost = {
                        desired: next,
                        keys: this.outermost.keys,
                        population,
                        source,
                    };
                }
                else {
                    const outermost = WatchPaths_1.WatchPaths.outermostDirectories(next, this.lexicalIdentities);
                    for (const key of [...next.keys()])
                        if (!outermost.has(key))
                            next.delete(key);
                    this.outermost = {
                        desired: next,
                        keys: outermost,
                        population,
                        source,
                    };
                }
            }
            desired = next;
        }
        return this.syncInputDirectories(this.directoryWatchers, desired, "compiler", process.platform === "win32", (location, error) => this.callbacks.onError(location, error)).registered;
    }
    /** All directory lanes must preserve rename and gap flags through batching. */
    syncInputDirectories(watchers, desired, lane, recursive, onError) {
        const created = [];
        const complete = (0, syncWatchers_1.syncWatchers)(watchers, desired, (location, key) => {
            const watcher = this.openDirectoryWatch(watcherRegistrationPath(location), recursive, (event, filename, gap) => this.deferNotification({
                gap: gap === true,
                lane,
                location,
                changed: filename === null
                    ? undefined
                    : node_path_1.default.resolve(location, filename),
                rename: event === "rename",
            }));
            created.push(key);
            return watcher;
        }, (location, error) => {
            if (lane === "project-input")
                this.projectInputWatchersReady = false;
            onError(location, error);
        }, () => !this.closed);
        return { complete, registered: created.some((key) => watchers.has(key)) };
    }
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
    deferNotification(notification) {
        if (this.closed)
            return;
        if (notification.changed !== undefined &&
            this.passesOverOwnWrite(notification.changed))
            return;
        const key = [
            notification.lane,
            notification.location,
            notification.changed ?? "",
        ].join("\0");
        const pending = this.pendingNotifications.get(key);
        if (pending !== undefined) {
            pending.rename ||= notification.rename;
            pending.gap ||= notification.gap;
            return;
        }
        this.pendingNotifications.set(key, { ...notification });
        if (this.notificationsScheduled)
            return;
        this.notificationsScheduled = true;
        setImmediate(() => this.decideNotifications());
    }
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
    passesOverOwnWrite(changed) {
        const identities = this.lexicalIdentities;
        if (!this.ownWriteDirectories().some((directory) => WatchPaths_1.WatchPaths.isPathWithin(directory, changed, identities)) ||
            this.isPluginInput(changed))
            return false;
        // Lowercase prefixes only narrow the exact containment test.
        const resolved = (0, resolveFilesystemPath_1.resolveFilesystemPath)(changed);
        const folded = resolved.toLowerCase();
        const holds = (file) => (0, resolveFilesystemPath_1.resolveFilesystemPath)(file).toLowerCase().startsWith(folded) &&
            WatchPaths_1.WatchPaths.isPathWithin(changed, file, identities);
        if (CompilerTrackedFilesIndex_1.CompilerTrackedFilesIndex.isAscii(resolved)) {
            const index = this.trackedFilesIndex();
            if (index.ancestorLowers.has(folded)) {
                for (const file of this.files.values())
                    if (holds(file))
                        return false;
            }
            else {
                for (const file of index.nonAscii)
                    if (WatchPaths_1.WatchPaths.isPathWithin(changed, file, identities))
                        return false;
            }
        }
        else {
            for (const file of this.files.values())
                if (holds(file))
                    return false;
        }
        for (const file of this.projectInputs.files)
            if (holds(file))
                return false;
        for (const file of this.projectInputs.reloadFiles ?? [])
            if (holds(file))
                return false;
        return true;
    }
    /**
     * The directories ttsc owns in this project's build cache, in each spelling
     * an event can name them by: the cache root and a ttsc-dedicated Go build
     * cache. They are resolved for the root the build reports
     * (`setProjectInputs`), or the configured one before that. A cache that
     * cannot be resolved names nothing and is asked again; one that does not
     * exist yet gains its physical spelling once it does.
     */
    ownWriteDirectories() {
        const root = this.projectInputs.root ||
            this.options.projectRoot ||
            (this.options.tsconfig === undefined
                ? this.options.cwd
                : node_path_1.default.dirname(node_path_1.default.resolve(this.options.cwd, this.options.tsconfig)));
        let owned = this.ownWrites;
        if (owned?.root !== root) {
            let paths;
            try {
                paths = (0, resolveSourceBuildCachePaths_1.resolveSourceBuildCachePaths)(root, this.options.cacheDir, SidecarEnvironment_1.SidecarEnvironment.merge(process.env, this.options.env));
            }
            catch {
                return [];
            }
            const lexical = [node_path_1.default.resolve(paths.root)];
            if (paths.goBuildRootSource !== "GOCACHE")
                lexical.push(node_path_1.default.resolve(paths.goBuildRoot));
            owned = {
                all: [...new Set(lexical)],
                lexical,
                physical: new Map(),
                root,
            };
            this.ownWrites = owned;
        }
        let resolvedNew = false;
        for (const directory of owned.lexical) {
            if (owned.physical.has(directory))
                continue;
            try {
                owned.physical.set(directory, node_fs_1.default.realpathSync.native(directory));
                resolvedNew = true;
            }
            catch {
                // Not created yet, so no event names it under another spelling.
            }
        }
        if (resolvedNew) {
            owned.all = [...new Set([...owned.lexical, ...owned.physical.values()])];
        }
        return owned.all;
    }
    decideNotifications() {
        this.notificationsScheduled = false;
        const pending = [...this.pendingNotifications.values()];
        this.pendingNotifications.clear();
        if (this.closed)
            return;
        const refreshes = [];
        const batch = {};
        for (const notification of pending) {
            if (notification.lane === "project-input") {
                this.refreshProjectInputs(notification.location, notification.changed, false, batch, !notification.rename && !notification.gap);
                continue;
            }
            batch.admission = undefined;
            this.decideCompilerDirectoryNotification(notification, refreshes);
        }
        if (refreshes.length === 0 || this.closed)
            return;
        this.beginLexicalTransaction();
        this.refreshFromDirectories(refreshes);
    }
    /**
     * Watch directories that appeared without anything the compiler reads, where
     * the backend does not hear below them already. An entry created before the
     * watch opened announced nothing, so each directory is looked at again.
     *
     * @returns Whether one of them now needs the listing.
     */
    observeCreatedDirectories(created) {
        if (process.platform === "win32")
            return false;
        const identities = this.projectInputIdentities();
        let observed = created.filter((directory) => !this.isCompilerOutputDirectory(directory) &&
            !this.isProjectInputDirectory(directory, identities));
        const extensions = this.trackedFilesIndex().extensions;
        while (observed.length !== 0) {
            const added = [];
            for (const directory of observed) {
                const key = this.pathKey(directory);
                if (this.observedDirectories.has(key))
                    continue;
                this.observedDirectories.set(key, directory);
                added.push(directory);
            }
            if (added.length === 0)
                return false;
            this.syncDirectoryWatchers();
            observed = [];
            for (const directory of added) {
                const current = (0, inspectCreatedDirectory_1.inspectCreatedDirectory)(directory, extensions, this.resolved?.mapped);
                if (current.holds)
                    return true;
                observed.push(...current.directories);
            }
        }
        return false;
    }
    /** Whether the root project's first membership still waits for a report. */
    rootListingPending() {
        return this.compilerListings.values().next().value?.pending === true;
    }
    /**
     * The directories of the current topology no watcher in `watchedBefore`
     * heard, or all of them when nothing heard any.
     */
    newlyCoveredDirectories(watchedBefore) {
        const covered = new Map();
        const heard = watchedBefore === undefined ? undefined : this.heardBy(watchedBefore);
        for (const [key, directory] of this.directories)
            if (heard === undefined || !heard(directory, key))
                covered.set(key, directory);
        return covered;
    }
    /**
     * `wasWatched` for many directories at once: each ancestor's answer is kept,
     * so directories sharing a chain walk it once (#2013).
     */
    heardBy(watched) {
        const answers = new Map();
        const heard = (directory, key = this.pathKey(directory)) => {
            const known = answers.get(key);
            if (known !== undefined)
                return known;
            let answer = watched.has(key);
            if (!answer && process.platform === "win32") {
                const parent = node_path_1.default.dirname(directory);
                answer = parent !== directory && heard(parent);
            }
            answers.set(key, answer);
            return answer;
        };
        return heard;
    }
    /**
     * Whether the directories a registration newly covered may hold a compiler
     * input the membership behind the watch never read (#2016). An entry counts
     * when its name is one a watch event for it would list for
     * (`compilerMayReadName`), and the walk enters what the registered watchers
     * hear (`syncDirectoryWatchers` registers recursively on Windows only), so
     * the window admits what the steady watch does (#2065).
     */
    registrationMayHideInputs(directories, heardBefore) {
        const extensions = this.trackedFilesIndex().extensions;
        const mapped = this.resolved?.mapped ?? [];
        const heard = heardBefore === undefined ? undefined : this.heardBy(heardBefore);
        const ownWrites = this.ownWriteDirectories();
        return (0, registeredDirectoriesMayHoldInputs_1.registeredDirectoriesMayHoldInputs)({
            changedAt: compilerEntryChangedAt,
            directories: directories.values(),
            recursive: process.platform === "win32",
            // Outputs and ttsc's own build cache hold nothing the compiler reads,
            // however recently a build wrote there.
            settled: (directory) => {
                const key = this.pathKey(directory);
                return (directories.has(key) ||
                    this.isCompilerOutputDirectory(directory) ||
                    ownWrites.some((owned) => WatchPaths_1.WatchPaths.isPathWithin(owned, directory, this.lexicalIdentities)) ||
                    (heard !== undefined && heard(directory, key)));
            },
            known: (file) => {
                const key = this.pathKey(file);
                return this.files.has(key) || this.outputFiles.has(key);
            },
            readable: (file) => (0, compilerMayReadName_1.compilerMayReadName)(file, (extension) => extensions.has(extension), mapped),
            since: this.compilerMembershipReadSince(true),
        });
    }
    /**
     * When the earliest compiler read behind the current membership started, or
     * undefined when some project's membership has no read of a known start
     * behind it (#2018).
     *
     * @param skipPending Leave out a root project whose first membership waits
     *   for a report, which answers it anyway.
     */
    compilerMembershipReadSince(skipPending = false) {
        let since;
        for (const listing of this.compilerListings.values()) {
            if (skipPending && listing.pending === true)
                continue;
            if (listing.since === undefined)
                return undefined;
            since =
                since === undefined ? listing.since : Math.min(since, listing.since);
        }
        return since;
    }
    /**
     * Whether a watcher of `watched` heard `directory`: it is one of them, or,
     * under the recursive Windows backend, lies below one.
     */
    wasWatched(directory, watched) {
        for (let current = directory;;) {
            if (watched.has(this.pathKey(current)))
                return true;
            const parent = node_path_1.default.dirname(current);
            if (process.platform !== "win32" || parent === current)
                return false;
            current = parent;
        }
    }
    /** Decide one merged directory notification of the compiler lane. */
    decideCompilerDirectoryNotification(notification, refreshes) {
        this.beginLexicalTransaction();
        const { changed, location } = notification;
        const pluginInput = changed ?? location;
        if (this.isPluginInput(pluginInput)) {
            this.notePluginNotification(pluginInput);
            return;
        }
        const plan = (0, planCompilerDirectoryWatchEvent_1.planCompilerDirectoryWatchEvent)({
            changed,
            contentChangedAt: compilerContentChangedAt,
            event: notification.rename ? "rename" : "change",
            exists: node_fs_1.default.existsSync,
            inspectDirectory: inspectCreatedDirectory_1.inspectCreatedDirectory,
            mapped: this.resolved?.mapped ?? [],
            isDirectory: WatchPaths_1.WatchPaths.isDirectory,
            location,
            identities: this.lexicalIdentities,
            outputFiles: this.outputFiles,
            outputs: this.outputs.values(),
            platform: process.platform,
            readSince: this.compilerMembershipReadSince(),
            trackedFiles: this.files,
            trackedIndex: this.trackedFilesIndex(),
        });
        this.rearmFileWatchers(plan.rearm);
        for (const file of this.compilerChangesToReport(plan.changes, changed, notification.gap)) {
            this.reportCompilerFileChange(file);
        }
        if (plan.refresh || this.observeCreatedDirectories(plan.observe ?? [])) {
            if (process.env.TTSC_WATCH_DEBUG_INPUTS)
                this.writeDebug(`[ttsc:debug] compiler directory refresh ${JSON.stringify({ location, changed: changed ?? null })}\n`);
            refreshes.push({ changed, location });
            // A package.json moves module formats, exports and type roots without
            // moving membership, so a listing alone would rebuild nothing. tsc's
            // watch rebuilds for the package.json files it resolved through, which
            // lie in a member's directory or above it. Another one, such as an
            // unrelated package an install writes, reaches the Program only by
            // moving membership, which the listing reports.
            if (plan.refresh &&
                changed !== undefined &&
                plan.changes.length === 0 &&
                node_path_1.default.basename(changed).toLowerCase() === "package.json" &&
                this.memberAncestors().has(this.pathKey(node_path_1.default.dirname(changed))))
                this.callbacks.onInputChange({
                    invalidate: true,
                    kind: "compiler",
                    path: changed,
                });
        }
    }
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
    scheduleCompilerPostRegistrationReconciliation(directories, heardBefore, skipUnobservedProjectInputWatchRoots, reuseListings) {
        if (this.closed)
            return;
        if (directories.size !== 0) {
            // The earliest registration's watchers bound what was heard; a later
            // one's directories are inspected themselves.
            if (this.compilerPostRegistrationDirectories.size === 0 ||
                heardBefore === undefined)
                this.compilerPostRegistrationHeard = heardBefore;
            for (const [key, directory] of directories)
                this.compilerPostRegistrationDirectories.set(key, directory);
            this.compilerPostRegistrationSkipUnobservedProjectInputWatchRoots =
                this.compilerPostRegistrationSkipUnobservedProjectInputWatchRoots &&
                    skipUnobservedProjectInputWatchRoots;
            this.compilerPostRegistrationReuseListings =
                this.compilerPostRegistrationReuseListings && reuseListings;
        }
        if (this.compilerPostRegistrationReconciliationScheduled)
            return;
        this.compilerPostRegistrationReconciliationScheduled = true;
        queueMicrotask(() => {
            this.compilerPostRegistrationReconciliationScheduled = false;
            if (this.closed)
                return;
            this.beginLexicalTransaction();
            const directories = this.compilerPostRegistrationDirectories;
            const heardBefore = this.compilerPostRegistrationHeard;
            const skipUnobservedProjectInputWatchRoots = this.compilerPostRegistrationSkipUnobservedProjectInputWatchRoots;
            const reuseListings = this.compilerPostRegistrationReuseListings;
            this.compilerPostRegistrationDirectories = new Map();
            this.compilerPostRegistrationHeard = undefined;
            this.compilerPostRegistrationSkipUnobservedProjectInputWatchRoots = true;
            this.compilerPostRegistrationReuseListings = true;
            const changed = [];
            const rearm = [];
            for (const file of this.files.values()) {
                const movement = this.compilerFileMovement(file);
                if (this.compilerMovementReports(file, movement))
                    changed.push(file);
                if (movement.owner)
                    rearm.push(file);
            }
            // A replacement can move the path to a new inode without changing its
            // bytes. Rebind an ordinary source without inventing a content change;
            // report a config owner transition because it can change resolution.
            // Missing entries remain covered by their parent directory.
            this.rearmFileWatchers(rearm, true);
            for (const file of changed) {
                this.reportCompilerFileChange(file);
            }
            if (directories.size === 0)
                return;
            if (this.membershipAwaitsReport) {
                // The report inspects these once it names the root project's members.
                const awaited = this.awaitedRegistration;
                if (awaited === undefined)
                    this.awaitedRegistration = { directories, heard: heardBefore };
                else {
                    for (const [key, directory] of directories)
                        awaited.directories.set(key, directory);
                    if (heardBefore === undefined)
                        awaited.heard = undefined;
                }
                return;
            }
            if (!this.registrationMayHideInputs(directories, heardBefore))
                return;
            try {
                // An entry no watcher announced may be a newly included source, so
                // re-resolve even when every tracked stamp is unchanged.
                this.refreshCompilerInputs(true, skipUnobservedProjectInputWatchRoots, reuseListings);
            }
            catch (error) {
                const reported = new Set(changed.map((file) => this.pathKey(file)));
                const reconciledChange = changed.length === 1 ? changed[0] : undefined;
                for (const reload of (0, reloadInputsForFailedTopologyRefresh_1.reloadInputsForFailedTopologyRefresh)(this.reloadFiles.values(), reconciledChange, this.lexicalIdentities)) {
                    if (reported.has(this.pathKey(reload)))
                        continue;
                    this.callbacks.onInputChange({ kind: "config", path: reload });
                }
                this.callbacks.onError(reconciledChange === undefined
                    ? (this.options.projectRoot ?? this.options.cwd)
                    : node_path_1.default.dirname(reconciledChange), error);
            }
        });
    }
    /**
     * Narrow a plan's changes to tracked files whose bytes actually moved.
     *
     * A named event checks its file even when time and size stayed still. A gap
     * can hide such a rewrite anywhere under the watched root, so every candidate
     * gets a strong check. Ordinary broad scans still use metadata first.
     */
    compilerChangesToReport(changes, changed, gap) {
        return changes.filter((file) => {
            const movement = this.compilerFileMovement(file, changed !== undefined || gap);
            return this.compilerMovementReports(file, movement);
        });
    }
    /**
     * Let a selected project input consume its compiler content notification.
     * Both lanes watch a resolveJsonModule file, but its project fingerprint
     * decides the resident update once whichever backend hears the edit first. A
     * missing compiler member instead reconciles Program membership before a
     * stale file-watch notification can schedule a second build.
     */
    reportCompilerFileChange(location) {
        const changed = node_path_1.default.resolve(location);
        const listings = [...this.compilerListings.values()];
        const owners = listings.filter((listing) => (listing.inputSet ??= new Set(listing.inputs)).has(changed));
        // A path no listing names, such as a config, can move any of them.
        for (const listing of owners.length === 0 ? listings : owners)
            listing.stale = true;
        if (this.classifyCompilerInput(location) === "compiler") {
            if (node_fs_1.default.existsSync(location)) {
                if (this.projectInputMatches.size !== 0) {
                    const key = this.lexicalIdentities.resolve(location).key;
                    if (this.projectInputMatches.has(key) &&
                        this.refreshProjectInputs(node_path_1.default.dirname(location), location))
                        return;
                }
            }
            else {
                this.refreshFromDirectory(node_path_1.default.dirname(location), location);
                if (!this.files.has(this.pathKey(location)))
                    return;
            }
        }
        const kind = this.classifyCompilerInput(location);
        if (kind === "config")
            this.reportConfigChange(location);
        else
            this.callbacks.onInputChange({ kind, path: location });
    }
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
    reportConfigChange(location, always = false) {
        const key = this.pathKey(location);
        const state = configAnnouncementState(location);
        if (state === undefined)
            this.announcedConfigStates.delete(key);
        else if (!always && this.announcedConfigStates.get(key) === state)
            return;
        else
            this.announcedConfigStates.set(key, state);
        this.callbacks.onInputChange({ kind: "config", path: location });
    }
    rearmFileWatchers(files, skipMissing = false) {
        for (const file of files) {
            const key = this.pathKey(file);
            const watcher = this.fileWatchers.get(key);
            if (watcher === undefined)
                continue;
            watcher.close();
            this.fileWatchers.delete(key);
        }
        if (this.syncFileWatchers(skipMissing)) {
            this.scheduleCompilerPostRegistrationReconciliation(new Map(), undefined, true, true);
        }
    }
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
    syncExtraWatchers(retryRacedAlias = true) {
        const directories = new Map();
        const registrations = new Map();
        const topologyEntries = new Map();
        const byteWatches = new Map();
        const appeared = [];
        let racedAliases;
        for (const input of this.extraInputs) {
            const inputKey = this.pathKey(input);
            const watchByteEntry = (entry) => {
                const separator = entry.lastIndexOf(0x2f);
                const directory = entry.subarray(0, Math.max(1, separator));
                const name = entry.subarray(separator + 1);
                const key = JSON.stringify([
                    "byte-entry",
                    inputKey,
                    entry.toString("hex"),
                ]);
                directories.set(key, input);
                byteWatches.set(key, { directory, name });
            };
            const watchedBefore = this.watchedExtraInputs.has(inputKey);
            let physical = watcherRegistrationPath(input);
            let identity = pluginWatchRootIdentity(physical);
            let entries = new Set();
            let byteRoot;
            if (physical !== input || identity === undefined) {
                let endpoint;
                entries = new Set((0, pluginInputAliasEntries_1.pluginInputAliasEntries)([input], {
                    directory: (target) => {
                        endpoint = target;
                    },
                    rawEntry: watchByteEntry,
                }));
                // The same link traversal owns the watched entries and the current
                // target. A dangling replacement must retire the previous tree.
                physical =
                    endpoint === undefined ? input : watcherRegistrationPath(endpoint);
                if (endpoint === input && physical !== input) {
                    byteRoot = pluginWatchBytePath(input);
                    if (byteRoot !== undefined)
                        physical = input;
                }
                identity =
                    endpoint === undefined
                        ? undefined
                        : pluginWatchRootIdentity(byteRoot ?? physical);
            }
            let targets = identity === undefined
                ? []
                : (0, collectPluginSourceDirectories_1.collectPluginSourceDirectories)(physical, this.readDirectory);
            if (identity !== undefined &&
                (physical !== input || byteRoot !== undefined) &&
                pluginWatchRootIdentity(input) !== identity) {
                // The scanned tree can stay intact while the declaration retargets.
                // Keep the topology subscriptions and give the new target one fresh
                // reconciliation after those subscriptions are live.
                targets = [];
                (racedAliases ??= new Set()).add(input);
            }
            for (const target of targets) {
                const directory = physical === input
                    ? target
                    : node_path_1.default.resolve(input, node_path_1.default.relative(physical, target));
                const lexicalKey = this.pathKey(directory);
                const byteTarget = byteRoot === undefined
                    ? undefined
                    : target === input
                        ? byteRoot
                        : Buffer.concat([
                            byteRoot,
                            Buffer.from(`/${node_path_1.default.relative(input, target)}`),
                        ]);
                const key = JSON.stringify([
                    lexicalKey,
                    byteTarget === undefined
                        ? target
                        : ["byte", byteTarget.toString("hex")],
                    identity,
                ]);
                directories.set(key, directory);
                if (byteTarget === undefined)
                    registrations.set(key, target);
                else
                    byteWatches.set(key, { directory: byteTarget });
                if (watchedBefore && !this.extraWatchers.has(key)) {
                    appeared.push([key, directory]);
                }
            }
            if (targets.length !== 0) {
                if (byteRoot !== undefined)
                    watchByteEntry(byteRoot);
                else if (node_path_1.default.dirname(physical) !== physical)
                    entries.add(physical);
            }
            for (const entry of entries) {
                const parent = watcherRegistrationPath(node_path_1.default.dirname(entry));
                const name = node_path_1.default.basename(entry);
                const key = JSON.stringify([
                    "entry",
                    this.pathKey(input),
                    parent,
                    name,
                ]);
                directories.set(key, input);
                registrations.set(key, parent);
                topologyEntries.set(key, name);
            }
        }
        (0, syncWatchers_1.syncWatchers)(this.extraWatchers, directories, (location, key) => {
            const byteWatch = byteWatches.get(key);
            if (byteWatch !== undefined)
                return this.openFileWatch(byteWatch.directory, { encoding: "buffer", persistent: true }, (_event, filename) => {
                    this.beginLexicalTransaction();
                    if (filename === null || byteWatch.name !== undefined) {
                        if (filename === null || byteWatch.name?.equals(filename))
                            this.notePluginNotification(location);
                        return;
                    }
                    const name = filename.toString();
                    if (!Buffer.from(name).equals(filename)) {
                        this.notePluginNotification(location);
                        return;
                    }
                    const changed = node_path_1.default.resolve(location, name);
                    if (this.isPluginInput(changed))
                        this.notePluginNotification(changed);
                });
            const registration = registrations.get(key);
            const topologyEntry = topologyEntries.get(key);
            return this.openDirectoryWatch(registration, false, (_event, filename) => {
                this.beginLexicalTransaction();
                if (topologyEntry !== undefined) {
                    if (filename === null ||
                        this.lexicalIdentities.lexicalMatches(node_path_1.default.join(registration, topologyEntry), node_path_1.default.join(registration, filename)))
                        this.notePluginNotification(location);
                    return;
                }
                const changed = filename === null ? undefined : node_path_1.default.resolve(location, filename);
                // The one decision every watcher that hears a plugin path shares;
                // here it drops the entry of a directory the build passes over.
                if (changed !== undefined && !this.isPluginInput(changed))
                    return;
                this.notePluginNotification(changed ?? location);
            });
        }, (location, error) => this.callbacks.onError(location, error), () => this.closed === false);
        this.watchedExtraInputs = new Set(this.extraInputs.map((input) => this.pathKey(input)));
        for (const [key, directory] of appeared) {
            // Only a directory now watched: one whose registration failed was
            // reported through `onError`, and one gone meanwhile holds nothing.
            if (!this.extraWatchers.has(key))
                continue;
            let entries;
            try {
                entries = node_fs_1.default.readdirSync(directory);
            }
            catch {
                continue;
            }
            for (const name of entries) {
                const entry = node_path_1.default.join(directory, name);
                if (this.isPluginInput(entry))
                    this.notePluginNotification(entry);
            }
        }
        if (racedAliases !== undefined && retryRacedAlias)
            this.schedulePluginAliasRetry(racedAliases);
    }
    /** Coalesce refused aliases into one owned reconciliation turn. */
    schedulePluginAliasRetry(aliases) {
        const pending = this.pluginAliasRetry;
        if (pending !== undefined) {
            for (const input of aliases)
                pending.aliases.add(input);
            return;
        }
        const immediate = setImmediate(() => {
            this.pluginAliasRetry = undefined;
            if (this.closed)
                return;
            this.beginLexicalTransaction();
            // A link move can precede the new subscription and leave no child
            // entries to replay. Compare the declaration against its old state.
            for (const input of this.extraInputs)
                if (aliases.has(input))
                    this.recordPluginNotification(input, input);
            if (this.pluginNotificationsScheduled ||
                this.pendingPluginNotifications.size === 0)
                return;
            this.pluginNotificationsScheduled = true;
            this.decidePluginNotifications(false);
        });
        this.pluginAliasRetry = { aliases, immediate };
    }
    syncProjectInputWatchers(skipUnobservedProjectInputWatchRoots = false) {
        if (this.closed)
            return;
        const retryPending = skipUnobservedProjectInputWatchRoots && !this.projectInputWatchersReady;
        this.projectInputWatchersReady = false;
        const identities = this.projectInputIdentities();
        const desired = new Map();
        const required = new Map();
        // Declarations no recursive root may observe, by the directory whose
        // immediate entries observe them instead. Globs never join it.
        const entries = {
            coverage: new Map(),
            directories: new Map(),
        };
        for (const file of this.projectInputDeclarations("file")) {
            if (this.isProjectInputCompilerOutput(file, identities))
                continue;
            const location = this.projectInputWatchRoot("file", file, node_path_1.default.dirname(file));
            this.retainProjectInputWatchRoot(required, desired, identities, location, node_path_1.default.dirname(file), skipUnobservedProjectInputWatchRoots, entries);
        }
        for (const glob of this.projectInputDeclarations("glob")) {
            const root = (0, literalGlobRoot_1.literalGlobRoot)(glob);
            if (this.isProjectInputCompilerOutput(root, identities, "directory")) {
                continue;
            }
            const location = this.projectInputWatchRoot("glob", glob, root);
            this.retainProjectInputWatchRoot(required, desired, identities, location, root, skipUnobservedProjectInputWatchRoots);
        }
        for (const file of this.projectInputDeclarations("reload")) {
            if (this.isProjectInputCompilerOutput(file, identities))
                continue;
            const location = this.projectInputWatchRoot("reload", file, node_path_1.default.dirname(file));
            this.retainProjectInputWatchRoot(required, desired, identities, location, node_path_1.default.dirname(file), skipUnobservedProjectInputWatchRoots, entries);
        }
        for (const directory of this.projectInputDeclarations("reload-directory")) {
            if (this.isProjectInputCompilerOutput(directory, identities, "directory")) {
                continue;
            }
            const location = this.projectInputWatchRoot("reload-directory", directory, directory);
            this.retainProjectInputWatchRoot(required, desired, identities, location, directory, skipUnobservedProjectInputWatchRoots, entries);
        }
        const active = new Map();
        for (const location of (0, projectInputActiveWatchDirectories_1.projectInputActiveWatchDirectories)(desired.values(), identities)) {
            const identity = identities.resolve(location);
            active.set(identity.key, identity.path);
        }
        this.projectInputRequiredWatchRoots = required;
        this.projectInputEntryCoverage = entries.coverage;
        const roots = this.syncInputDirectories(this.projectInputWatchers, active, "project-input", true, (location, error) => {
            const key = identities.resolve(location).key;
            const firstFailure = !this.projectInputRejectedWatchRoots.has(key);
            this.projectInputRejectedWatchRoots.add(key);
            this.callbacks.onError(location, error);
            if (firstFailure && !this.closed) {
                this.scheduleProjectInputWatcherRecovery();
            }
        });
        if (this.closed)
            return;
        this.projectInputWatchersReady =
            roots.complete && !this.projectInputRecoveryScheduled && !retryPending;
        const entryRegistered = this.syncProjectInputEntryWatchers(entries.directories);
        if (this.closed)
            return;
        if (!this.projectInputRecoveryScheduled) {
            this.reportUnobservedProjectInputWatchRoots(required);
        }
        const linkRegistered = this.syncProjectInputLinkWatchers(identities);
        if (this.projectInputUnobservedWatchRoots.size !== 0)
            this.projectInputWatchersReady = false;
        const watcherRegistered = roots.registered || entryRegistered || linkRegistered;
        if (watcherRegistered) {
            this.scheduleProjectInputPostRegistrationReconciliation();
        }
        this.callbacks.onProjectInputWatchRoots?.([...this.projectInputWatchers.keys()]
            .map((key) => active.get(key) ?? identities.resolve(key).path)
            .sort());
    }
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
    syncProjectInputEntryWatchers(directories) {
        return this.syncInputDirectories(this.projectInputEntryWatchers, directories, "project-input", false, (location, error) => {
            this.callbacks.onError(location, error);
            if (!this.closed && !this.projectInputRecoveryScheduled)
                this.reportUnobservedProjectInputWatchRoots(this.projectInputRequiredWatchRoots);
        }).registered;
    }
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
    syncProjectInputLinkWatchers(identities) {
        const desired = new Map();
        for (const kind of ["file", "reload"]) {
            for (const declaration of this.projectInputDeclarations(kind)) {
                const declared = node_path_1.default.resolve(declaration);
                // The test is whether the declaration is itself a link, not whether its
                // spelling is canonical. Comparing against the resolved identity would
                // admit every declaration whose ancestor is aliased — which on macOS is
                // every declaration under the system temporary directory — and it would
                // still miss the retarget, because the watcher goes below the link.
                if (!isSymbolicLink(declared))
                    continue;
                if (this.isProjectInputCompilerOutput(declared, identities))
                    continue;
                const parent = WatchPaths_1.WatchPaths.nearestExistingDirectory(node_path_1.default.dirname(declared));
                if (parent === undefined)
                    continue;
                desired.set(identities.resolve(parent).key, parent);
            }
        }
        return this.syncInputDirectories(this.projectInputLinkWatchers, desired, "project-input", false, (location, error) => this.callbacks.onError(location, error)).registered;
    }
    /** Drop the watcher that just reported a directory replacement. */
    retireProjectInputWatcher(location, identities) {
        const key = identities.resolve(location).key;
        // A plain directory watcher binds an inode, so a replacement strands it
        // exactly as it strands a recursive root. Both maps are keyed the same way,
        // so both are retired together and the next sync reinstalls whichever the
        // declarations still call for.
        for (const watchers of [
            this.projectInputWatchers,
            this.projectInputEntryWatchers,
            this.projectInputLinkWatchers,
        ]) {
            const watcher = watchers.get(key);
            if (watcher === undefined)
                continue;
            watcher.close();
            watchers.delete(key);
        }
    }
    retainProjectInputWatchRoot(required, desired, identities, location, target, skipUnobservedProjectInputWatchRoots, entries) {
        const requiredIdentity = identities.resolve(location ?? target);
        required.set(requiredIdentity.key, requiredIdentity.path);
        if (skipUnobservedProjectInputWatchRoots) {
            const retainedActiveRoot = [...this.projectInputWatchers.keys()].find((root) => (0, isProjectInputPathIdentityWithin_1.isProjectInputPathIdentityWithin)(root, requiredIdentity.key));
            if (retainedActiveRoot !== undefined) {
                desired.set(retainedActiveRoot, retainedActiveRoot);
                return;
            }
        }
        if (skipUnobservedProjectInputWatchRoots &&
            this.projectInputUnobservedWatchRoots.has(requiredIdentity.key)) {
            return;
        }
        if (location === undefined) {
            // Every recursive candidate holds the project. A declaration that
            // changes only through one directory's immediate entries is observed
            // there without a recursive watch; a glob, which passes no plan, stays
            // unobserved and is reported.
            if (entries === undefined)
                return;
            const directory = ProjectInputWatchRules_1.ProjectInputWatchRules.projectInputEntryWatchDirectory(target);
            if (directory === undefined)
                return;
            const identity = identities.resolve(directory);
            entries.directories.set(identity.key, identity.path);
            entries.coverage.set(requiredIdentity.key, identity.key);
            return;
        }
        const available = (0, projectInputAvailableWatchDirectory_1.projectInputAvailableWatchDirectory)(location, this.projectInputRejectedWatchRoots, identities, this.projectInputs.root);
        if (available === undefined)
            return;
        const identity = identities.resolve(available);
        desired.set(identity.key, identity.path);
    }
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
    scheduleProjectInputWatcherRecovery() {
        if (this.projectInputRecoveryScheduled)
            return;
        this.projectInputRecoveryScheduled = true;
        queueMicrotask(() => {
            this.beginLexicalTransaction();
            try {
                let previousRejectionCount = -1;
                while (this.closed === false &&
                    previousRejectionCount !== this.projectInputRejectedWatchRoots.size) {
                    previousRejectionCount = this.projectInputRejectedWatchRoots.size;
                    this.syncProjectInputWatchers();
                }
            }
            finally {
                this.projectInputRejectedWatchRoots.clear();
                this.projectInputRecoveryScheduled = false;
                if (!this.closed) {
                    this.reportUnobservedProjectInputWatchRoots(this.projectInputRequiredWatchRoots);
                }
            }
        });
    }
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
    scheduleProjectInputPostRegistrationReconciliation() {
        if (this.closed ||
            this.projectInputPostRegistrationReconciliationScheduled) {
            return;
        }
        this.projectInputPostRegistrationReconciliationScheduled = true;
        queueMicrotask(() => {
            this.projectInputPostRegistrationReconciliationScheduled = false;
            if (this.closed)
                return;
            this.beginLexicalTransaction();
            this.refreshPublishedProjectInputIdentities();
            this.refreshProjectInputs(this.projectInputs.root, undefined, true);
        });
    }
    /**
     * Re-resolve declarations after watcher registration.
     *
     * A missing path can become a symlink before the handoff scan. The retained
     * normalized snapshot still names the pre-link spelling in that case, so a
     * scan can find the first target file without installing the physical owner
     * that must observe later target changes.
     */
    refreshPublishedProjectInputIdentities() {
        const identities = this.projectInputIdentities();
        const next = normalizeProjectInputSnapshot(this.declaredProjectInputs, identities);
        if (projectInputSnapshotsEqual(this.projectInputs, next, identities))
            return;
        this.projectInputs = next;
        this.resetProjectInputDeclarations();
        this.pruneProjectInputWatchRoots([next, this.declaredProjectInputs]);
    }
    /** Drop retained owner choices for declarations no longer published. */
    pruneProjectInputWatchRoots(snapshots) {
        const declarations = new Set(snapshots.flatMap((snapshot) => [
            ...snapshot.files.map((file) => projectInputDeclarationKey("file", file)),
            ...snapshot.globs.map((glob) => projectInputDeclarationKey("glob", glob)),
            ...(snapshot.reloadFiles ?? []).map((file) => projectInputDeclarationKey("reload", file)),
            ...(snapshot.reloadDirectories ?? []).map((directory) => projectInputDeclarationKey("reload-directory", directory)),
        ]));
        for (const key of this.projectInputWatchRoots.keys()) {
            if (!declarations.has(key))
                this.projectInputWatchRoots.delete(key);
        }
    }
    /** Report only newly uncovered project-input roots as an observation loss. */
    reportUnobservedProjectInputWatchRoots(required) {
        const active = [...this.projectInputWatchers.keys()];
        const unavailable = new Map([...required].filter(([key]) => {
            const entry = this.projectInputEntryCoverage.get(key);
            if (entry !== undefined && this.projectInputEntryWatchers.has(entry))
                return false;
            return active.every((root) => !(0, isProjectInputPathIdentityWithin_1.isProjectInputPathIdentityWithin)(root, key));
        }));
        const newlyUnavailable = [...unavailable]
            .filter(([key]) => !this.projectInputUnobservedWatchRoots.has(key))
            .map(([, location]) => location)
            .sort();
        this.projectInputUnobservedWatchRoots = unavailable;
        if (newlyUnavailable.length !== 0) {
            this.callbacks.onProjectInputWatchUnavailable?.(newlyUnavailable);
        }
    }
    /** Only publication and registration handoff replace declaration spellings. */
    resetProjectInputDeclarations() {
        this.declarationSpellings.clear();
        this.projectInputNames = undefined;
    }
    /**
     * One snapshot holding every spelling of every declaration.
     *
     * Consumers that decide from a population rather than from a single path have
     * to see both, or half of them answer from the file a link pointed at when
     * the snapshot was published while the event they are judging resolved to the
     * file it points at now.
     */
    projectInputPopulation() {
        return {
            files: this.projectInputDeclarations("file"),
            globs: this.projectInputDeclarations("glob"),
            reloadDirectories: this.projectInputDeclarations("reload-directory"),
            reloadFiles: this.projectInputDeclarations("reload"),
            root: this.projectInputs.root,
        };
    }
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
    projectInputDeclarations(kind) {
        const known = this.declarationSpellings.get(kind);
        if (known !== undefined)
            return known;
        const select = (snapshot) => kind === "file"
            ? snapshot.files
            : kind === "glob"
                ? snapshot.globs
                : kind === "reload"
                    ? (snapshot.reloadFiles ?? [])
                    : (snapshot.reloadDirectories ?? []);
        const seen = new Set();
        const declarations = [];
        for (const entry of [
            ...select(this.projectInputs),
            ...select(this.declaredProjectInputs),
        ]) {
            const key = (0, resolveProjectInputPath_1.resolveProjectInputPath)(entry);
            if (seen.has(key))
                continue;
            seen.add(key);
            declarations.push(entry);
        }
        this.declarationSpellings.set(kind, declarations);
        return declarations;
    }
    projectInputWatchRoot(kind, declaration, target) {
        const key = projectInputDeclarationKey(kind, declaration);
        const retained = this.projectInputWatchRoots.get(key);
        if (retained !== undefined && WatchPaths_1.WatchPaths.isDirectory(retained))
            return retained;
        const resolved = ProjectInputWatchRules_1.ProjectInputWatchRules.projectInputRecursiveWatchRoot(target, this.projectInputs.root, this.projectInputIdentities());
        if (resolved !== undefined)
            this.projectInputWatchRoots.set(key, resolved);
        return resolved;
    }
    /**
     * A regular file edited in place must name a component of an exact
     * declaration to affect it. Include ancestors for missing descendants and
     * both spellings for aliases. Only the spellings survive a poll. Physical
     * matches, directory digests and replacements still use fresh observations.
     */
    unrelatedProjectFile(changed, population, identities) {
        if (population.globs.length !== 0 ||
            !this.projectInputWatchersReady ||
            this.projectInputLinkWatchers.size !== 0 ||
            !CompilerTrackedFilesIndex_1.CompilerTrackedFilesIndex.isAscii(changed) ||
            !isExistingRegularFile(changed))
            return false;
        if (this.projectInputNames === undefined) {
            const names = new Map();
            const uncertain = [];
            for (const file of [
                ...population.files,
                ...(population.reloadFiles ?? []),
            ]) {
                const resolved = node_path_1.default.resolve(file);
                if (!CompilerTrackedFilesIndex_1.CompilerTrackedFilesIndex.isAscii(resolved) ||
                    (process.platform === "win32" && resolved.includes("~"))) {
                    // Native aliases can cross the ASCII boundary. Recheck only these
                    // declarations alongside every matching name.
                    uncertain.push(file);
                    continue;
                }
                for (const part of resolved.toLowerCase().split(node_path_1.default.sep)) {
                    if (!part)
                        continue;
                    const candidates = names.get(part);
                    if (candidates === undefined)
                        names.set(part, [file]);
                    else
                        candidates.push(file);
                }
            }
            this.projectInputNames = { byName: names, uncertain };
        }
        const { byName, uncertain } = this.projectInputNames;
        const candidates = byName.get(node_path_1.default.basename(changed).toLowerCase()) ?? [];
        const files = uncertain.length === 0 ? candidates : [...candidates, ...uncertain];
        // Containment includes equality. A possible match goes through the full
        // decision below, which distinguishes reload files from ordinary inputs.
        return !(0, projectInputTopologyMayAffect_1.projectInputTopologyMayAffect)({ ...population, files, reloadFiles: [] }, changed, this.projectInputMatches, identities);
    }
    refreshProjectInputs(location, changed, skipUnobservedProjectInputWatchRoots = false, batch, contentEvent = false) {
        // Only consecutive rejected notifications from the same poll can share
        // observations. Drop the view before any scan, rebind or callback (#2118).
        const admission = batch?.admission;
        if (batch)
            batch.admission = undefined;
        if (!admission)
            this.beginLexicalTransaction();
        try {
            const previous = this.projectInputMatches;
            const identities = this.projectInputIdentities();
            // Admission and reload classification must use the same declarations.
            const population = admission?.population ?? this.projectInputPopulation();
            const matches = admission?.matches ?? createProjectInputMatcher(population, identities);
            const changedKey = changed === undefined ? undefined : identities.resolve(changed).key;
            const tracked = changed !== undefined &&
                (previous.has(changedKey) ||
                    // A removed child can no longer be statted, but changes its parent.
                    previous.has(identities.resolve(node_path_1.default.dirname(changed)).key));
            const unrelated = contentEvent &&
                changed !== undefined &&
                !tracked &&
                this.unrelatedProjectFile(changed, population, identities);
            const directlyMatched = tracked || (changed !== undefined && !unrelated && matches(changed));
            const topologyMatched = changed !== undefined &&
                !unrelated &&
                (!directlyMatched || !!process.env.TTSC_WATCH_DEBUG_INPUTS) &&
                (0, projectInputTopologyMayAffect_1.projectInputTopologyMayAffect)(population, changed, previous, identities);
            if (changed !== undefined && !directlyMatched && !topologyMatched) {
                if (batch)
                    batch.admission = admission ?? { population, matches };
                return false;
            }
            if (changed !== undefined &&
                this.isProjectInputCompilerOutput(changed, identities))
                return false;
            // Rearm before snapshotting. A watcher that has to be replaced stops
            // delivering the moment it is closed, so a scan taken first would become
            // the baseline for a window in which nothing was watched, and anything
            // written there would never be announced again. Reinstalling first makes
            // the scan below observe whatever the gap swallowed.
            const strandsWatchers = changed !== undefined &&
                (0, projectInputReplacementStrandsWatchers_1.projectInputReplacementStrandsWatchers)(population, changed, identities);
            if (strandsWatchers) {
                this.retireProjectInputWatcher(location, identities);
                this.syncProjectInputWatchers();
            }
            const fingerprintOptions = changedKey === undefined
                ? undefined
                : {
                    named: changedKey,
                    snapshots: this.projectInputFileSnapshots,
                };
            // When a named event hits an already-tracked regular non-symlink file
            // (e.g. an in-place edit or atomic rename-over-file) and does not strand
            // watchers, editing that file cannot add or remove glob members on its
            // own (#2113). Check explicit declarations and carry over previously
            // matched glob files instead of walking every glob directory tree; if any
            // carried-over glob file vanished or changed kind, fall back to the full
            // glob walk immediately.
            let next;
            let nextGlobKeys;
            let scanned;
            if (changed !== undefined &&
                changedKey !== undefined &&
                !strandsWatchers &&
                population.globs.length !== 0 &&
                previous.has(changedKey) &&
                isExistingRegularFile(changed)) {
                const explicit = this.collectExplicitProjectInputMatches(identities);
                next = new Map(explicit);
                nextGlobKeys = this.projectInputGlobKeys;
                for (const key of this.projectInputGlobKeys) {
                    const entry = previous.get(key);
                    if (entry !== undefined && !next.has(key))
                        next.set(key, entry);
                }
                scanned = fingerprintProjectInputMatches(next, this.readDirectory, fingerprintOptions);
                let carriedEntryChangedKind = false;
                for (const key of this.projectInputGlobKeys) {
                    if (!explicit.has(key) &&
                        next.has(key) &&
                        (scanned.snapshots.get(key)?.content ?? "") === "") {
                        carriedEntryChangedKind = true;
                        break;
                    }
                }
                if (carriedEntryChangedKind) {
                    const full = this.collectProjectInputMatches(identities);
                    next = full.matches;
                    nextGlobKeys = full.globKeys;
                    scanned = fingerprintProjectInputMatches(next, this.readDirectory, fingerprintOptions);
                }
            }
            else {
                const full = this.collectProjectInputMatches(identities);
                next = full.matches;
                nextGlobKeys = full.globKeys;
                // Every admitted event needs a scan. Only an unnamed event needs all bytes.
                scanned = fingerprintProjectInputMatches(next, this.readDirectory, fingerprintOptions);
            }
            const nextFingerprints = scanned.fingerprints;
            const { changedInputs, membershipChanged } = projectInputDelta({
                next,
                nextFingerprints,
                previous,
                previousFingerprints: this.projectInputFingerprints,
            });
            const contentChanged = changedInputs.length !== 0;
            const reconciledChange = reconcileProjectInputChange({
                changed,
                changedInputs,
                identities,
                next,
                previous,
                reloadDirectories: population.reloadDirectories ?? [],
            });
            // Both spellings classify the event. The normalized form names the file a
            // link pointed at when the snapshot was published, so after a retarget it
            // names the wrong one; only the declared form resolves to what the link
            // points at now, which is the selection this lane exists to protect.
            const reloadInput = {
                changed: reconciledChange,
                changedInputs,
                globs: population.globs,
                reloadDirectories: population.reloadDirectories ?? [],
                reloadFiles: population.reloadFiles ?? [],
            };
            const reload = (0, projectInputReloadEventShouldNotify_1.projectInputReloadEventShouldNotify)(reloadInput, identities);
            const invalidate = (0, projectInputMembershipInvalidatesProgram_1.projectInputMembershipInvalidatesProgram)({
                changed: reconciledChange,
                changedInputs,
                contentChanged,
                next,
                previous,
            });
            this.projectInputMatches = next;
            this.projectInputGlobKeys = nextGlobKeys;
            this.projectInputFingerprints = nextFingerprints;
            this.projectInputFileSnapshots = scanned.snapshots;
            this.syncProjectInputWatchers(skipUnobservedProjectInputWatchRoots);
            // A JSON/TS/JS project-input member can simultaneously enter or leave
            // the compiler Program. Reconcile the compiler watch snapshot before
            // scheduling its resident invalidation, so runWatch's post-cycle refresh
            // does not rediscover the same delta as a broader execution reload.
            if (invalidate) {
                this.refreshCompilerInputs(false, skipUnobservedProjectInputWatchRoots);
            }
            const notify = (0, projectInputEventShouldNotify_1.projectInputEventShouldNotify)({
                contentChanged,
                directlyMatched,
                membershipChanged,
            }) &&
                (reconciledChange === undefined ||
                    this.isProjectInputCompilerOutput(reconciledChange, identities) ===
                        false);
            this.reportProjectInputDecision({
                source: "project-input",
                location,
                namedChange: changed ?? null,
                ...reloadInput,
                directlyMatched,
                topologyMatched,
                membershipChanged,
                contentChanged,
                reload,
                invalidate,
                notify,
            });
            if (notify) {
                if (reload && reconciledChange !== undefined)
                    this.reportConfigChange(reconciledChange, membershipChanged);
                else
                    this.callbacks.onInputChange(reload
                        ? { kind: "config", path: reconciledChange }
                        : {
                            ...(invalidate ? { invalidate: true } : {}),
                            kind: "project",
                            path: reconciledChange,
                        });
            }
            return true;
        }
        catch (error) {
            // A rename can invalidate the old filesystem object before the
            // replacement is readable. Rebind ancestor ownership even when the
            // population scan races that transient gap, so a later create cannot be
            // stranded without a watcher.
            this.syncProjectInputWatchers(skipUnobservedProjectInputWatchRoots);
            this.callbacks.onError(location, error);
            return false;
        }
    }
    collectExplicitProjectInputMatches(identities) {
        const matches = new Map();
        // Both spellings are scanned, and each is resolved here rather than when
        // the snapshot arrived. A declaration reached through a symlink otherwise
        // keeps the identity it had when it was published, so retargeting the link
        // moves no key, changes no fingerprint, and the cycle never learns that the
        // bytes it depends on are now a different file.
        for (const file of this.projectInputDeclarations("file")) {
            if (node_fs_1.default.existsSync(file) &&
                this.isProjectInputCompilerOutput(file, identities) === false) {
                const identity = identities.resolve(file);
                matches.set(identity.key, identity.path);
            }
        }
        for (const file of this.projectInputDeclarations("reload")) {
            if (node_fs_1.default.existsSync(file) &&
                this.isProjectInputCompilerOutput(file, identities) === false) {
                const identity = identities.resolve(file);
                matches.set(identity.key, identity.path);
            }
        }
        for (const directory of this.projectInputDeclarations("reload-directory")) {
            if (WatchPaths_1.WatchPaths.isDirectory(directory) &&
                this.isProjectInputCompilerOutput(directory, identities, "directory") === false) {
                const identity = identities.resolve(directory);
                matches.set(identity.key, identity.path);
            }
        }
        return matches;
    }
    collectProjectInputMatches(identities = this.projectInputIdentities()) {
        const matches = this.collectExplicitProjectInputMatches(identities);
        const globKeys = new Set();
        const globRoots = new Map();
        for (const glob of this.projectInputDeclarations("glob")) {
            const root = (0, literalGlobRoot_1.literalGlobRoot)(glob);
            if (WatchPaths_1.WatchPaths.isDirectory(root) === false ||
                this.isProjectInputCompilerOutput(root, identities, "directory")) {
                continue;
            }
            const compiled = compileProjectInputGlob(glob, identities);
            const group = globRoots.get(compiled.rootKey) ?? {
                root: compiled.rootPath,
                patterns: [],
            };
            group.patterns.push(compiled);
            globRoots.set(compiled.rootKey, group);
        }
        // One native walk serves all patterns below a physical ancestor. Per-file
        // matching compiles each pattern once and prunes subtrees no pattern can
        // reach, avoiding per-entry `realpathSync` and `RegExp` allocations (#2113).
        for (const root of (0, projectInputActiveWatchDirectories_1.projectInputActiveWatchDirectories)([...globRoots.values()].map((group) => group.root), identities)) {
            const rootSensitive = identities.caseSensitive(root);
            const patterns = [...globRoots.values()]
                .filter((group) => identities.isWithin(root, group.root))
                .flatMap((group) => {
                const relativeRoot = node_path_1.default.relative(root, group.root);
                const prefix = relativeRoot === "" ? [] : relativeRoot.split(node_path_1.default.sep);
                const prefixLower = rootSensitive !== true
                    ? prefix.map((segment) => segment.toLowerCase())
                    : undefined;
                return group.patterns.map((compiled) => ({
                    compiled,
                    prefix,
                    prefixLower,
                }));
            });
            const stack = [
                { directory: root, parts: [] },
            ];
            while (stack.length !== 0) {
                const { directory: current, parts } = stack.pop();
                let entries;
                try {
                    entries = node_fs_1.default.readdirSync(current, { withFileTypes: true });
                }
                catch (error) {
                    if (WatchFileSnapshot_1.WatchFileSnapshot.vanished(error))
                        continue;
                    throw error;
                }
                for (const entry of entries) {
                    const location = node_path_1.default.join(current, entry.name);
                    if (entry.isDirectory()) {
                        const childParts = [...parts, entry.name];
                        if (!patterns.some((item) => globMayMatchBelow(item.compiled, item.prefix, item.prefixLower, rootSensitive, childParts)))
                            continue;
                        if (this.outputs.size !== 0 &&
                            this.isProjectInputCompilerOutput(location, identities, "directory"))
                            continue;
                        stack.push({ directory: location, parts: childParts });
                    }
                    else if (entry.isFile()) {
                        const childParts = [...parts, entry.name];
                        if (!patterns.some((item) => globMatchesRelative(item.compiled, item.prefix, item.prefixLower, rootSensitive, childParts)))
                            continue;
                        if (this.isProjectInputCompilerOutput(location, identities))
                            continue;
                        const identity = identities.resolve(location);
                        matches.set(identity.key, identity.path);
                        globKeys.add(identity.key);
                    }
                }
            }
        }
        return { matches, globKeys };
    }
    refreshFromDirectory(location, changed) {
        this.refreshFromDirectories([{ changed, location }]);
    }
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
    refreshFromDirectories(refreshes) {
        const identities = this.projectInputIdentities();
        for (const { changed } of refreshes) {
            if (changed !== undefined &&
                WatchPaths_1.WatchPaths.isDirectory(changed) &&
                this.isCompilerOutputDirectory(changed) === false &&
                this.isProjectInputDirectory(changed, identities) === false) {
                this.observedDirectories.set(this.pathKey(changed), changed);
            }
        }
        let refreshFailure;
        let reportedReloads;
        try {
            reportedReloads = this.refreshCompilerInputs(true, false);
        }
        catch (error) {
            refreshFailure = { error };
        }
        try {
            if (this.closed)
                return;
            const reported = reportedReloads ?? this.reconcileCompilerReloadFiles();
            if (refreshFailure !== undefined) {
                for (const { changed } of refreshes) {
                    for (const reload of (0, reloadInputsForFailedTopologyRefresh_1.reloadInputsForFailedTopologyRefresh)(this.reloadFiles.values(), changed, this.lexicalIdentities)) {
                        if (this.closed)
                            return;
                        const key = this.pathKey(reload);
                        if (reported.has(key))
                            continue;
                        reported.add(key);
                        this.callbacks.onInputChange({ kind: "config", path: reload });
                    }
                }
            }
        }
        catch (error) {
            this.callbacks.onError(refreshes[0].location, error);
        }
        finally {
            if (refreshFailure !== undefined)
                this.callbacks.onError(refreshes[0].location, refreshFailure.error);
        }
    }
    /** Consume changed reload baselines and rearm replaced file owners. */
    reconcileCompilerReloadFiles(strong = false) {
        const changed = [];
        const rearm = [];
        const reported = new Set();
        for (const reload of this.reloadFiles.values()) {
            if (this.closed)
                return reported;
            const movement = this.compilerFileMovement(reload, strong);
            if (movement.owner)
                rearm.push(reload);
            if (this.compilerMovementReports(reload, movement))
                changed.push(reload);
        }
        if (rearm.length !== 0)
            this.rearmFileWatchers(rearm, true);
        for (const reload of changed) {
            if (this.closed)
                break;
            reported.add(this.pathKey(reload));
            this.reportCompilerFileChange(reload);
        }
        return reported;
    }
    /**
     * The keys of every member's directory and its ancestors, computed once per
     * membership.
     */
    memberAncestors() {
        if (this.memberAncestorKeys?.files === this.files)
            return this.memberAncestorKeys.keys;
        const keys = new Set();
        const directories = new Set();
        for (const file of this.files.values())
            directories.add(node_path_1.default.dirname(file));
        for (const directory of directories)
            for (let current = directory;;) {
                const key = this.pathKey(current);
                if (keys.has(key))
                    break;
                keys.add(key);
                const parent = node_path_1.default.dirname(current);
                if (parent === current)
                    break;
                current = parent;
            }
        this.memberAncestorKeys = { files: this.files, keys };
        return keys;
    }
    isCompilerOutputDirectory(location) {
        return [...this.outputs.values()].some((output) => WatchPaths_1.WatchPaths.isPathWithin(output, location, this.lexicalIdentities));
    }
    isCompilerOutput(location) {
        return (this.outputFiles.has(this.pathKey(location)) ||
            this.isCompilerOutputDirectory(location));
    }
    isProjectInputCompilerOutput(location, identities, kind = "file") {
        return (0, projectInputCompilerOutputContains_1.projectInputCompilerOutputContains)({
            compilerInputs: this.files,
            cache: this.projectInputOutputs,
            identities,
            location,
            outputFiles: kind === "file" ? this.outputFiles : undefined,
            outputs: this.outputs,
            projectRoot: this.projectInputs.root,
        });
    }
    /**
     * A caller asking about many directories passes one identity transaction, so
     * each declared input is resolved once rather than once per directory.
     */
    isProjectInputDirectory(location, identities) {
        const resolved = node_path_1.default.resolve(location);
        return (this.projectInputs.files.some((file) => identities.isWithin(resolved, file) ||
            identities.isWithin(node_path_1.default.dirname(file), resolved)) ||
            (this.projectInputs.reloadFiles ?? []).some((file) => identities.isWithin(resolved, file) ||
                identities.isWithin(node_path_1.default.dirname(file), resolved)) ||
            (this.projectInputs.reloadDirectories ?? []).some((directory) => identities.isWithin(resolved, directory) ||
                identities.isWithin(directory, resolved)) ||
            this.projectInputs.globs.some((glob) => {
                const root = (0, literalGlobRoot_1.literalGlobRoot)(glob);
                return (identities.isWithin(root, resolved) ||
                    identities.isWithin(resolved, root));
            }));
    }
    classifyCompilerInput(location) {
        if (this.isPluginInput(location))
            return "plugin";
        return this.reloadFiles.has(this.pathKey(location)) ? "config" : "compiler";
    }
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
    notePluginNotification(location) {
        const resolved = node_path_1.default.resolve(location);
        const covering = this.extraInputs.filter((input) => (0, pluginSourceCovers_1.pluginSourceCovers)(input, resolved, "entry"));
        for (const input of covering.length === 0 ? this.extraInputs : covering)
            this.recordPluginNotification(input, location);
        if (this.pluginNotificationsScheduled)
            return;
        this.pluginNotificationsScheduled = true;
        // A watcher backend hands one delivery to its listeners within one turn
        // of the event loop, so the check phase after that turn holds all of it.
        setImmediate(() => this.decidePluginNotifications());
    }
    /** Retain one reportable location for an input's pending comparison. */
    recordPluginNotification(input, location) {
        const key = this.pathKey(input);
        const locations = this.pendingPluginNotifications.get(key) ?? new Set();
        locations.add(location);
        this.pendingPluginNotifications.set(key, locations);
    }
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
    decidePluginNotifications(retryRacedAlias = true) {
        if (this.closed) {
            this.pendingPluginNotifications = new Map();
            this.pluginNotificationsScheduled = false;
            return;
        }
        this.beginLexicalTransaction();
        // Still scheduled while syncing, so what the sync notes joins this decision
        // instead of scheduling another.
        this.syncExtraWatchers(retryRacedAlias);
        this.pluginNotificationsScheduled = false;
        const pending = this.pendingPluginNotifications;
        this.pendingPluginNotifications = new Map();
        const reported = new Set();
        for (const input of this.extraInputs) {
            const key = this.pathKey(input);
            const locations = pending.get(key);
            if (locations === undefined)
                continue;
            const state = pluginInputState(input, this.pluginInputIdentities);
            if (this.pluginInputStates.get(key) === state)
                continue;
            this.pluginInputStates.set(key, state);
            for (const location of locations) {
                if (reported.has(location))
                    continue;
                reported.add(location);
                this.callbacks.onInputChange({ kind: "plugin", path: location });
            }
        }
    }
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
    isPluginInput(location) {
        const resolved = node_path_1.default.resolve(location);
        if ((0, prunesPluginSourceDirectory_1.prunesPluginSourceDirectory)(node_path_1.default.basename(resolved)) &&
            WatchPaths_1.WatchPaths.isDirectory(resolved)) {
            return false;
        }
        return this.extraInputs.some((input) => (0, pluginSourceCovers_1.pluginSourceCovers)(input, resolved, "entry"));
    }
    writeDebug(text) {
        if (this.callbacks.onDebug !== undefined)
            this.callbacks.onDebug(text);
        else
            process.stdout.write(text);
    }
    reportProjectInputDecision(decision) {
        if (!process.env.TTSC_WATCH_DEBUG_INPUTS)
            return;
        this.writeDebug(`[ttsc:debug] project-input decision ${JSON.stringify(decision)}\n`);
    }
}
exports.WatchTopology = WatchTopology;
/**
 * When a path's content or metadata last changed, in epoch milliseconds: the
 * later of its modification and change times. A read that only updates the
 * last-access time moves neither (#2018).
 */
function compilerContentChangedAt(location) {
    return WatchFileSnapshot_1.WatchFileSnapshot.changedAt(WatchFileSnapshot_1.WatchFileSnapshot.stat(location));
}
/**
 * When the entry at `location` itself last changed, as
 * `compilerContentChangedAt` reads it, without following a link: a link's
 * parent watcher hears the link appear or move, never its target change.
 */
function compilerEntryChangedAt(location) {
    try {
        return WatchFileSnapshot_1.WatchFileSnapshot.changedAt(node_fs_1.default.lstatSync(location, { bigint: true, throwIfNoEntry: false }));
    }
    catch {
        return undefined;
    }
}
/**
 * Everything a compiler listing of `project` is asked with: the project, and
 * each option `listCompilerInputs` passes to the compiler. Two refreshes with
 * the same question ask the compiler the same thing; only the disk can answer
 * them differently.
 */
function listingQuestion(project, options) {
    return JSON.stringify([
        project.path,
        project.root,
        options.binary ?? null,
        options.compilerArgsCwd ?? null,
        options.env ?? null,
        options.passthrough ?? null,
        options.pinCompilerProject ?? null,
    ]);
}
function resolveWatchTopology(options, identities, getCompilerInputs, previous) {
    const selection = CompilerProjectSelection_1.CompilerProjectSelection.read(options);
    if (selection.inspectionError !== undefined)
        throw selection.inspectionError;
    options = {
        ...options,
        compilerArgsCwd: selection.compilerArgsCwd,
        pinCompilerProject: selection.projectGuard.length !== 0,
    };
    let analysisOnly = options.emit === false;
    // A positional file is emitted by building its whole project, so the
    // project's Program and references are its inputs as in project mode, as
    // tsc's watch of a file follows its imports.
    const projects = readReferencedProjects(selection.project, identities);
    const inspected = watchCompilerOptions(selection, options);
    const inputs = projects.map((project) => {
        const compilerInputs = getCompilerInputs(project, options);
        CompilerProjectSelection_1.CompilerProjectSelection.assertCurrent(selection);
        return compilerInputs;
    });
    const mapped = contentMapperSuffixes(projects);
    const basis = JSON.stringify([options, projects, inspected, mapped]);
    // Equal listings share their arrays. Keep the project order without
    // serializing every source path on every warm build (#2118).
    if (previous?.basis === basis &&
        inputs.every((files, i) => files === previous.inputs[i]))
        return previous;
    const files = new Map();
    const fixedOutputFiles = new Map();
    const outputFiles = new Map();
    const outputs = new Map();
    const reloadFiles = new Map();
    const roots = [];
    for (const [index, project] of projects.entries()) {
        const compilerInputs = inputs[index];
        if (project === projects[0]) {
            analysisOnly = watchTopologyAnalysisOnly(inspected.options, project);
        }
        roots.push(project.root);
        addPaths(files, project.configPaths, identities);
        addPaths(reloadFiles, project.configPaths, identities);
        addPaths(files, inspected.responseFiles, identities);
        addPaths(reloadFiles, inspected.responseFiles, identities);
        addPaths(files, compilerInputs, identities);
        // A positional build writes into a private directory and copies out one
        // file, so the project's own outputs are not its products.
        if (options.files.length !== 0)
            continue;
        const emit = effectiveCompilerEmit(project, inspected.options);
        const compilerOutputs = resolveCompilerOutputs(project, emit);
        addPaths(fixedOutputFiles, compilerOutputs.files, identities);
        addPaths(outputFiles, compilerOutputs.files, identities);
        if (!analysisOnly && (emit.javascript || emit.declaration)) {
            addPaths(outputFiles, inferPerSourceCompilerOutputs(project, emit, compilerInputs, identities), identities);
            addPaths(outputs, compilerOutputs.directories, identities);
        }
    }
    if (options.files.length !== 0) {
        const project = selection.project;
        const positionalInputs = options.files.map((file) => node_path_1.default.resolve(options.cwd, file));
        if (positionalInputs.length === 1 &&
            (options.emit ?? project.compilerOptions.noEmit !== true)) {
            const output = (0, resolveSingleFileOutput_1.resolveSingleFileOutput)({
                cliOutDir: options.outDir,
                cwd: options.cwd,
                file: positionalInputs[0],
                passthrough: options.passthrough,
                tsconfig: options.tsconfig,
            }, project);
            addPaths(fixedOutputFiles, [output], identities);
            addPaths(outputFiles, [output], identities);
        }
        addPaths(files, positionalInputs, identities);
    }
    CompilerProjectSelection_1.CompilerProjectSelection.assertCurrent(selection);
    return {
        analysisOnly,
        basis,
        inputs,
        mapped,
        directories: collectTopologyDirectories(files.values(), roots, identities),
        files,
        fixedOutputFiles,
        outputFiles,
        outputs,
        reloadFiles,
    };
}
/**
 * Share the root selection's observed options across its referenced projects.
 * The original request still reaches the compiler-input operation. Positional
 * output placement remains the single-file launcher's own copy policy.
 */
function watchCompilerOptions(selection, options) {
    return {
        options: { ...options, passthrough: selection.inspectedArgs },
        responseFiles: [...selection.observations.keys()],
    };
}
function watchTopologyAnalysisOnly(options, project) {
    const noEmit = passthroughBooleanOption((0, readCompilerOptionValues_1.readCompilerOptionValues)(options.passthrough).values, "--noEmit") ??
        (options.emit === undefined
            ? project.compilerOptions.noEmit === true
            : options.emit === false);
    return noEmit;
}
function readReferencedProjects(root, identities) {
    const projects = [];
    const queue = [root];
    const seen = new Set();
    for (let cursor = 0; cursor < queue.length; cursor++) {
        const project = queue[cursor];
        const key = WatchPaths_1.WatchPaths.pathKey(project.path, identities);
        if (seen.has(key))
            continue;
        seen.add(key);
        projects.push(project);
        for (const reference of readProjectReferences(project.path)) {
            queue.push((0, readProjectConfig_1.readProjectConfig)({
                cwd: node_path_1.default.dirname(project.path),
                tsconfig: reference,
            }));
        }
    }
    return projects;
}
/**
 * The suffixes the projects' content mappers admit, over every config in their
 * chains: an overridden declaration only costs a listing more.
 */
function contentMapperSuffixes(projects) {
    const suffixes = new Set();
    for (const config of new Set(projects.flatMap((p) => p.configPaths))) {
        let mappers;
        try {
            mappers = (0, readJsoncFile_1.readJsoncFile)(config).contentMappers;
        }
        catch {
            // An unreadable config fails the listing, which reports it.
        }
        for (const mapper of Array.isArray(mappers) ? mappers : [])
            if (isRecord(mapper) && Array.isArray(mapper.extensions))
                for (const suffix of mapper.extensions)
                    if (typeof suffix === "string" && suffix.length !== 0)
                        suffixes.add(suffix.toLowerCase());
    }
    return [...suffixes].sort();
}
function readProjectReferences(tsconfig) {
    const parsed = (0, readJsoncFile_1.readJsoncFile)(tsconfig);
    if (isRecord(parsed) === false ||
        Array.isArray(parsed.references) === false) {
        return [];
    }
    const base = node_path_1.default.dirname(tsconfig);
    const references = [];
    for (const reference of parsed.references) {
        if (isRecord(reference) === false ||
            typeof reference.path !== "string" ||
            reference.path.length === 0) {
            continue;
        }
        references.push(node_path_1.default.resolve(base, reference.path));
    }
    return references;
}
function listCompilerInputs(project, options) {
    const env = SidecarEnvironment_1.SidecarEnvironment.merge(process.env, options.env);
    const tsgo = (0, resolveTsgo_1.resolveTsgo)({
        binary: options.binary,
        cwd: project.root,
        env,
    });
    const result = (0, spawnNative_1.spawnNative)(tsgo.binary, [
        "-p",
        project.path,
        "--listFilesOnly",
        "--pretty",
        "false",
        ...(options.passthrough ?? []),
        ...(options.pinCompilerProject === true ? ["-p", project.path] : []),
    ], {
        cwd: options.compilerArgsCwd ?? project.root,
        additionalProjectRoots: [project.root, node_path_1.default.dirname(project.path)],
        env,
        encoding: "utf8",
    });
    if (result.error) {
        throw new Error(`ttsc: failed to list compiler inputs: ${result.error.message}`);
    }
    // `--listFilesOnly` is the authority for compiler inputs. A path may also be
    // a predicted product of another input, but that collision does not revoke
    // its Program membership—especially while the compiler is reporting an
    // overwrite diagnostic. Product inference is used only to classify future
    // filesystem events, never to subtract from the compiler's answer.
    const inputs = (0, outputText_1.outputText)(result.stdout)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => node_path_1.default.isAbsolute(line))
        .map((line) => node_path_1.default.resolve(line));
    if (result.status !== 0 && inputs.length === 0) {
        throw new Error(`ttsc: failed to list compiler inputs:\n${(0, outputText_1.outputText)(result.stderr) || (0, outputText_1.outputText)(result.stdout)}`);
    }
    return inputs;
}
function resolveCompilerOutputs(project, emit) {
    const directories = new Set();
    const files = new Set();
    if (emit.outDir !== undefined &&
        (emit.javascript || (emit.declaration && emit.declarationDir === undefined))) {
        directories.add(emit.outDir);
    }
    if (emit.declaration && emit.declarationDir !== undefined) {
        directories.add(emit.declarationDir);
    }
    if (emit.incremental) {
        files.add(defaultTsBuildInfoFile(project, emit));
    }
    return {
        directories: [...directories],
        files: [...files],
    };
}
function inferPerSourceCompilerOutputs(project, emit, inputs, identities) {
    if (!emit.javascript && !emit.declaration)
        return [];
    const outputs = new Set();
    // TypeScript-Go 7 requires an explicit rootDir when output layout would
    // otherwise need inference. While reporting TS5011 it still emits relative
    // to the config directory, so the watch model must use that same recovery
    // layout rather than the legacy common-source-directory rule.
    const sourceRoot = emit.rootDir ?? project.root;
    for (const input of inputs) {
        const extension = node_path_1.default.extname(input).toLowerCase();
        if (/\.d\.(?:ts|mts|cts)$/i.test(input))
            continue;
        const stem = input.slice(0, -extension.length);
        const mappedStem = (directory, adjacentWhenOutside) => {
            if (directory === undefined)
                return stem;
            if (!WatchPaths_1.WatchPaths.isPathWithin(sourceRoot, input, identities)) {
                return adjacentWhenOutside ? stem : undefined;
            }
            return node_path_1.default.resolve(directory, node_path_1.default.relative(sourceRoot, stem));
        };
        if (extension === ".json") {
            if (emit.javascript &&
                emit.resolveJsonModule &&
                emit.outDir !== undefined) {
                const jsonStem = mappedStem(emit.outDir, false);
                if (jsonStem !== undefined)
                    outputs.add(`${jsonStem}.json`);
            }
            continue;
        }
        if (!ProjectInputWatchRules_1.ProjectInputWatchRules.isCompilerEmittableSourceExtension(extension))
            continue;
        if (emit.javascript &&
            (emit.outDir !== undefined ||
                !isJavaScriptSourceExtension(extension) ||
                (extension === ".jsx" && emit.jsx !== "preserve"))) {
            const javascriptExtension = extension === ".mts" || extension === ".mjs"
                ? ".mjs"
                : extension === ".cts" || extension === ".cjs"
                    ? ".cjs"
                    : (extension === ".tsx" || extension === ".jsx") &&
                        emit.jsx === "preserve"
                        ? ".jsx"
                        : ".js";
            const javascriptStem = mappedStem(emit.outDir, true);
            if (javascriptStem !== undefined) {
                const javascript = javascriptStem + javascriptExtension;
                outputs.add(javascript);
                if (emit.sourceMap)
                    outputs.add(`${javascript}.map`);
            }
        }
        if (emit.declaration) {
            const declarationExtension = extension === ".mts" || extension === ".mjs"
                ? ".d.mts"
                : extension === ".cts" || extension === ".cjs"
                    ? ".d.cts"
                    : ".d.ts";
            const declarationStem = mappedStem(emit.declarationDir ?? emit.outDir, true);
            if (declarationStem !== undefined) {
                const declaration = declarationStem + declarationExtension;
                outputs.add(declaration);
                if (emit.declarationMap)
                    outputs.add(`${declaration}.map`);
            }
        }
    }
    return [...outputs];
}
function isJavaScriptSourceExtension(extension) {
    return [".cjs", ".js", ".jsx", ".mjs"].includes(extension);
}
function effectiveCompilerEmit(project, options) {
    const compilerOptions = project.compilerOptions;
    const passthrough = (0, readCompilerOptionValues_1.readCompilerOptionValues)(options.passthrough).values;
    const noEmit = passthroughBooleanOption(passthrough, "--noEmit") ??
        (options.emit === false
            ? true
            : options.emit === true
                ? false
                : compilerOptions.noEmit === true);
    const composite = passthroughBooleanOption(passthrough, "--composite") ??
        compilerOptions.composite === true;
    const incremental = composite ||
        (passthroughBooleanOption(passthrough, "--incremental") ??
            compilerOptions.incremental === true);
    const emitDeclarationOnly = passthroughBooleanOption(passthrough, "--emitDeclarationOnly") ??
        (options.emit === true
            ? false
            : compilerOptions.emitDeclarationOnly === true);
    const declaration = !noEmit &&
        (composite ||
            (passthroughBooleanOption(passthrough, "--declaration") ??
                compilerOptions.declaration === true));
    const javascript = !noEmit && !emitDeclarationOnly;
    const sourceMap = javascript &&
        (passthroughBooleanOption(passthrough, "--sourceMap") ??
            compilerOptions.sourceMap === true) &&
        !(passthroughBooleanOption(passthrough, "--inlineSourceMap") ??
            compilerOptions.inlineSourceMap === true);
    const declarationMap = declaration &&
        (passthroughBooleanOption(passthrough, "--declarationMap") ??
            compilerOptions.declarationMap === true);
    const cliOutDir = passthroughPathOption(passthrough, "--outDir");
    const cliDeclarationDir = passthroughPathOption(passthrough, "--declarationDir");
    const cliRootDir = passthroughPathOption(passthrough, "--rootDir");
    const cliTsBuildInfoFile = passthroughPathOption(passthrough, "--tsBuildInfoFile");
    // Presence carries explicit null/empty enum resets. A configured JSX string
    // follows JSON's lowercase-only contract, never the CLI whitespace trim.
    const rawJsx = passthrough.has("jsx")
        ? passthrough.get("jsx")
        : typeof compilerOptions.jsx === "string"
            ? (0, normalizeCompilerEnumValue_1.normalizeCompilerEnumValue)(compilerOptions.jsx, "json")
            : undefined;
    const jsx = typeof rawJsx === "string" ? rawJsx : undefined;
    const compilerCwd = options.compilerArgsCwd ?? project.root;
    return {
        declaration,
        declarationDir: cliDeclarationDir === null
            ? undefined
            : cliDeclarationDir !== undefined
                ? node_path_1.default.resolve(compilerCwd, cliDeclarationDir)
                : typeof compilerOptions.declarationDir === "string"
                    ? node_path_1.default.resolve(compilerOptions.declarationDir)
                    : undefined,
        declarationMap,
        incremental,
        javascript,
        outDir: cliOutDir === null
            ? undefined
            : cliOutDir !== undefined
                ? node_path_1.default.resolve(compilerCwd, cliOutDir)
                : options.outDir !== undefined
                    ? node_path_1.default.resolve(options.cwd, options.outDir)
                    : typeof compilerOptions.outDir === "string"
                        ? node_path_1.default.resolve(compilerOptions.outDir)
                        : undefined,
        resolveJsonModule: passthroughBooleanOption(passthrough, "--resolveJsonModule") ??
            compilerOptions.resolveJsonModule === true,
        rootDir: cliRootDir === null
            ? undefined
            : cliRootDir !== undefined
                ? node_path_1.default.resolve(compilerCwd, cliRootDir)
                : typeof compilerOptions.rootDir === "string"
                    ? node_path_1.default.resolve(compilerOptions.rootDir)
                    : undefined,
        sourceMap,
        tsBuildInfoFile: cliTsBuildInfoFile === null
            ? undefined
            : cliTsBuildInfoFile !== undefined
                ? node_path_1.default.resolve(compilerCwd, cliTsBuildInfoFile)
                : typeof compilerOptions.tsBuildInfoFile === "string"
                    ? node_path_1.default.resolve(compilerOptions.tsBuildInfoFile)
                    : undefined,
        jsx,
    };
}
function defaultTsBuildInfoFile(project, emit) {
    if (emit.tsBuildInfoFile !== undefined)
        return emit.tsBuildInfoFile;
    const configWithoutExtension = replaceOutputExtension(project.path, "");
    if (emit.outDir === undefined)
        return `${configWithoutExtension}.tsbuildinfo`;
    const relative = emit.rootDir === undefined
        ? node_path_1.default.basename(configWithoutExtension)
        : node_path_1.default.relative(emit.rootDir, configWithoutExtension);
    return node_path_1.default.resolve(emit.outDir, `${relative}.tsbuildinfo`);
}
function replaceOutputExtension(location, extension) {
    const current = node_path_1.default.extname(location);
    return current === ""
        ? `${location}${extension}`
        : `${location.slice(0, -current.length)}${extension}`;
}
function passthroughBooleanOption(values, name) {
    const value = values.get(name.slice(2));
    return typeof value === "boolean"
        ? value
        : value === null
            ? false
            : undefined;
}
function passthroughPathOption(values, name) {
    const value = values.get(name.slice(2));
    return typeof value === "string" || value === null ? value : undefined;
}
function collectTopologyDirectories(files, roots, identities) {
    const directories = new Map();
    const rootEntries = roots.map((root) => {
        const key = WatchPaths_1.WatchPaths.pathKey(root, identities);
        directories.set(key, root);
        return { key, root };
    });
    // A directory a walk reached already holds its whole walk to its root, so a
    // sibling's walk stops there instead of repeating it (#2013). Deduplicating
    // immediate parent directories first avoids repeating root checks for every
    // sibling file in the same directory (#2113). A preset root is not a walk:
    // a nested root does not hold the directories above it.
    const walked = new Set();
    const seenDirectories = new Set();
    for (const file of files) {
        const directory = node_path_1.default.dirname(file);
        if (seenDirectories.has(directory))
            continue;
        seenDirectories.add(directory);
        const matchedRoot = rootEntries.find((candidate) => WatchPaths_1.WatchPaths.isPathWithin(candidate.root, directory, identities));
        if (matchedRoot === undefined) {
            directories.set(WatchPaths_1.WatchPaths.pathKey(directory, identities), directory);
            continue;
        }
        let current = directory;
        while (true) {
            const key = WatchPaths_1.WatchPaths.pathKey(current, identities);
            if (walked.has(key))
                break;
            walked.add(key);
            directories.set(key, current);
            if (key === matchedRoot.key)
                break;
            const parent = node_path_1.default.dirname(current);
            if (parent === current)
                break;
            current = parent;
        }
    }
    return directories;
}
/** Distinguish replacement of a directory at the same physical spelling. */
function pluginWatchRootIdentity(directory) {
    try {
        const stat = node_fs_1.default.statSync(directory, { bigint: true });
        if (!stat.isDirectory())
            return undefined;
        return `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`;
    }
    catch {
        return undefined;
    }
}
/** Preserve a POSIX physical pathname that cannot round-trip through UTF-8. */
function pluginWatchBytePath(input) {
    if (process.platform === "win32")
        return undefined;
    try {
        const physical = node_fs_1.default.realpathSync.native(input, { encoding: "buffer" });
        if (!Buffer.from(physical.toString()).equals(physical))
            return physical;
    }
    catch {
        // The target disappeared between the link walk and canonical lookup.
    }
    return undefined;
}
function closeWatchers(watchers) {
    for (const watcher of watchers.values())
        watcher.close();
    watchers.clear();
}
function addPaths(target, paths, identities) {
    for (const location of paths) {
        const resolved = node_path_1.default.resolve(location);
        target.set(WatchPaths_1.WatchPaths.pathKey(resolved, identities), resolved);
    }
}
function uniqueExistingPaths(paths, identities) {
    const unique = new Map();
    for (const location of paths) {
        if (location.length === 0)
            continue;
        const resolved = node_path_1.default.resolve(location);
        unique.set(WatchPaths_1.WatchPaths.pathKey(resolved, identities), resolved);
    }
    return [...unique.values()];
}
function normalizeProjectInputSnapshot(snapshot, identities) {
    const files = new Map();
    const globs = new Map();
    const reloadDirectories = new Map();
    const reloadFiles = new Map();
    for (const file of snapshot.files) {
        const identity = identities.resolve(file);
        files.set(identity.key, identity.path);
    }
    for (const glob of snapshot.globs) {
        const identity = identities.resolve(glob);
        globs.set(identity.key, identity.path.split(node_path_1.default.sep).join("/"));
    }
    for (const file of snapshot.reloadFiles ?? []) {
        const identity = identities.resolve(file);
        reloadFiles.set(identity.key, identity.path);
    }
    for (const directory of snapshot.reloadDirectories ?? []) {
        const identity = identities.resolve(directory);
        reloadDirectories.set(identity.key, identity.path);
    }
    return {
        files: [...files.values()].sort(),
        globs: [...globs.values()].sort(),
        reloadDirectories: [...reloadDirectories.values()].sort(),
        reloadFiles: [...reloadFiles.values()].sort(),
        root: identities.resolve(snapshot.root).path,
    };
}
function projectInputSnapshotsEqual(left, right, identities) {
    return (
    // Every sibling comparison in this class decides on identity, and this one
    // is only safe today because both operands come from the same normalizer.
    identities.resolve(left.root || ".").key ===
        identities.resolve(right.root || ".").key &&
        arraysEqual(left.files, right.files) &&
        arraysEqual(left.globs, right.globs) &&
        arraysEqual(left.reloadDirectories ?? [], right.reloadDirectories ?? []) &&
        arraysEqual(left.reloadFiles ?? [], right.reloadFiles ?? []));
}
function projectInputDeclarationKey(kind, declaration) {
    return `${kind}\0${(0, resolveProjectInputPath_1.resolveProjectInputPath)(declaration)}`;
}
function isSymbolicLink(location) {
    try {
        return node_fs_1.default.lstatSync(location).isSymbolicLink();
    }
    catch {
        return false;
    }
}
/** Whether `location` is an existing regular non-symlink file on disk. */
function isExistingRegularFile(location) {
    try {
        return node_fs_1.default.lstatSync(location, { throwIfNoEntry: false })?.isFile() === true;
    }
    catch {
        return false;
    }
}
/**
 * Match locations against one project-input snapshot within one identity
 * transaction. Exact-file keys, non-recursive reload directories and compiled
 * glob patterns are indexed once on the first query, so a membership change of
 * C compiler files against N declared files costs O(C + N) lookups instead of
 * O(C × N). For non-symlink regular files, parent-directory resolution rejects
 * files outside every declared directory or glob root without calling
 * `realpathSync` per file (#2113).
 */
function createProjectInputMatcher(snapshot, identities) {
    let prepared;
    const parentDirectoryMayMatch = new Map();
    return (location) => {
        if (prepared === undefined) {
            const exactFiles = [...snapshot.files, ...(snapshot.reloadFiles ?? [])];
            const reloadDirs = snapshot.reloadDirectories ?? [];
            const globs = snapshot.globs.map((glob) => compileProjectInputGlob(glob, identities));
            if (exactFiles.length === 0 &&
                reloadDirs.length === 0 &&
                globs.length === 0) {
                prepared = {
                    empty: true,
                    fileParentKeys: new Set(),
                    files: new Set(),
                    globs: [],
                    reloadDirectoryKeys: new Set(),
                };
            }
            else {
                const files = new Set();
                const fileParentKeys = new Set();
                for (const file of exactFiles) {
                    const resolved = identities.resolve(file);
                    files.add(resolved.key);
                    fileParentKeys.add(identities.resolve(node_path_1.default.dirname(resolved.path)).key);
                }
                const reloadDirectoryKeys = new Set(reloadDirs.map((directory) => identities.resolve(directory).key));
                prepared = {
                    empty: false,
                    fileParentKeys,
                    files,
                    globs,
                    reloadDirectoryKeys,
                };
            }
        }
        if (prepared.empty)
            return false;
        const resolvedLocation = node_path_1.default.resolve(location);
        const parentDir = node_path_1.default.dirname(resolvedLocation);
        if (parentDir !== resolvedLocation &&
            isExistingRegularFile(resolvedLocation)) {
            let mayMatch = parentDirectoryMayMatch.get(parentDir);
            if (mayMatch === undefined) {
                const parentKey = identities.resolve(parentDir).key;
                mayMatch =
                    prepared.fileParentKeys.has(parentKey) ||
                        prepared.reloadDirectoryKeys.has(parentKey) ||
                        prepared.globs.some((glob) => (0, isProjectInputPathIdentityWithin_1.isProjectInputPathIdentityWithin)(glob.rootKey, parentKey));
                parentDirectoryMayMatch.set(parentDir, mayMatch);
            }
            if (!mayMatch)
                return false;
        }
        const candidate = identities.resolve(resolvedLocation);
        if (prepared.files.has(candidate.key))
            return true;
        if (prepared.reloadDirectoryKeys.size !== 0) {
            if (prepared.reloadDirectoryKeys.has(candidate.key) ||
                prepared.reloadDirectoryKeys.has(identities.resolve(parentDir).key) ||
                prepared.reloadDirectoryKeys.has(identities.resolve(node_path_1.default.dirname(candidate.path)).key))
                return true;
        }
        return prepared.globs.some((glob) => matchesCompiledProjectInputGlob(glob, candidate));
    };
}
/**
 * Attribute a complete population scan to the changes it actually observed.
 *
 * Observer attention can arrive late for bytes already admitted while another
 * member has changed. Such a name must not consume that member's delta under
 * the wrong path or select execution reload for unchanged selection bytes. A
 * directory event remains a valid cause when it contains every changed member.
 * Ancestor resolution-directory digests accompany those members rather than
 * replace their identity; unrelated directory deltas remain separate. When only
 * those digests changed, an untracked native name can still explain an
 * immediate-entry change whose member was not selected, but not another
 * directory's independent delta.
 */
function reconcileProjectInputChange(input) {
    const directories = new Set(input.reloadDirectories.map((location) => input.identities.resolve(location).key));
    const members = input.changedInputs.filter((location) => !directories.has(input.identities.resolve(location).key));
    const memberAncestors = new Set();
    for (const member of members) {
        let ancestor = node_path_1.default.dirname(input.identities.resolve(member).path);
        while (true) {
            const identity = input.identities.resolve(ancestor);
            if (memberAncestors.has(identity.key))
                break;
            memberAncestors.add(identity.key);
            const parent = node_path_1.default.dirname(identity.path);
            if (parent === identity.path)
                break;
            ancestor = parent;
        }
    }
    const observed = input.changedInputs.filter((location) => {
        const key = input.identities.resolve(location).key;
        return !directories.has(key) || !memberAncestors.has(key);
    });
    const changed = input.changed;
    if (changed !== undefined) {
        const key = input.identities.resolve(changed).key;
        if (observed.every((location) => input.identities.isWithin(changed, location)) ||
            (members.length === 0 &&
                !input.previous.has(key) &&
                !input.next.has(key) &&
                observed.every((location) => input.identities.resolve(location).key ===
                    input.identities.resolve(node_path_1.default.dirname(changed)).key))) {
            return changed;
        }
    }
    return observed.length === 1 ? observed[0] : undefined;
}
/**
 * Each snapshot has one fingerprint per match. A new spelling of the same
 * identity changes membership alone. Keep removals and edits in previous order,
 * followed by additions in current order.
 */
function projectInputDelta(input) {
    const { next, nextFingerprints, previous, previousFingerprints } = input;
    const changedInputs = [];
    let retained = 0;
    let membershipChanged = previous.size !== next.size;
    for (const [key, before] of previous) {
        const after = next.get(key);
        if (before !== after)
            membershipChanged = true;
        if (after === undefined)
            changedInputs.push(before);
        else {
            retained++;
            if (previousFingerprints.get(key) !== nextFingerprints.get(key))
                changedInputs.push(after);
        }
    }
    if (retained < next.size)
        for (const [key, location] of next)
            if (!previous.has(key))
                changedInputs.push(location);
    return { changedInputs, membershipChanged };
}
function compilerMembershipChange(previous, next) {
    const changed = new Map();
    for (const [key, location] of previous) {
        if (next.has(key) === false)
            changed.set(key, location);
    }
    for (const [key, location] of next) {
        if (previous.has(key) === false)
            changed.set(key, location);
    }
    return [...changed.values()].sort();
}
function projectInputCompilerMembershipChange(snapshot, changed, identities) {
    if (changed.length === 0 ||
        (snapshot.files.length === 0 &&
            snapshot.globs.length === 0 &&
            (snapshot.reloadFiles?.length ?? 0) === 0 &&
            (snapshot.reloadDirectories?.length ?? 0) === 0)) {
        return [];
    }
    const matches = createProjectInputMatcher(snapshot, identities);
    return changed.filter((location) => ProjectInputWatchRules_1.ProjectInputWatchRules.projectInputPathMayAffectProgram(location) &&
        matches(location));
}
/**
 * Name a compiler-membership transition as the recursive project watcher does.
 *
 * Creating the first member below a missing glob root makes Windows report the
 * root directory before it reports the member. Reload-directory fingerprints
 * must see that same causal path: the new root then explains its ancestor's
 * immediate-entry delta instead of turning ordinary project data into a cold
 * selection reload. The deepest matching glob owns the most specific delivery.
 */
function projectInputCompilerMembershipProjectChanges(locations, globs, identities) {
    const roots = globs.map((glob) => identities.resolve((0, literalGlobRoot_1.literalGlobRoot)(glob)));
    const changes = new Map();
    for (const location of locations) {
        const candidate = identities.resolve(location);
        let root;
        for (const entry of roots) {
            if (identities.isWithin(entry.path, candidate.path) &&
                (root === undefined || entry.path.length > root.path.length)) {
                root = entry;
            }
        }
        const change = root ?? candidate;
        changes.set(change.key, change.path);
    }
    return [...changes.values()].sort();
}
/**
 * Fingerprint every matched project input: a directory by its entries, a file
 * by its bytes.
 *
 * Without `previous`, every file is read. With it, a file keeps its previous
 * digest while its metadata and physical owner hold, unless it is the `named`
 * path, whose bytes are always read: a notification that names a file is the
 * one whose same-size rewrite within a timestamp tick metadata cannot show.
 */
function fingerprintProjectInputMatches(matches, readDirectory, previous) {
    const fingerprints = new Map();
    const snapshots = new Map();
    for (const [key, location] of matches) {
        const before = previous?.snapshots.get(key);
        if (before !== undefined && key !== previous?.named) {
            const stats = WatchFileSnapshot_1.WatchFileSnapshot.stat(location);
            if (stats?.isDirectory()) {
                fingerprints.set(key, fingerprintProjectInputDirectory(location, readDirectory));
                continue;
            }
            const metadata = WatchFileSnapshot_1.WatchFileSnapshot.stamp(stats, "");
            if (metadata.content !== "" &&
                before.content === metadata.content &&
                before.owner === metadata.owner) {
                fingerprints.set(key, before.fingerprint);
                snapshots.set(key, before);
                continue;
            }
        }
        const read = WatchFileSnapshot_1.WatchFileSnapshot.read(location);
        if (read.stats?.isDirectory()) {
            fingerprints.set(key, fingerprintProjectInputDirectory(location, readDirectory));
            continue;
        }
        const snapshot = WatchFileSnapshot_1.WatchFileSnapshot.stamp(read.stats, read.fingerprint);
        fingerprints.set(key, snapshot.fingerprint);
        snapshots.set(key, snapshot);
    }
    return { fingerprints, snapshots };
}
/**
 * A reload file's physical owner and bytes, or its absence. A directory has no
 * comparable state: a reload naming one stands for any change of its entries.
 */
function configAnnouncementState(location) {
    const { stats, fingerprint } = WatchFileSnapshot_1.WatchFileSnapshot.read(location);
    if (stats === undefined)
        return "";
    if (!stats.isFile())
        return undefined;
    return `${stats.dev}:${stats.ino}:${fingerprint}`;
}
function fingerprintProjectInputFile(location) {
    return WatchFileSnapshot_1.WatchFileSnapshot.read(location).fingerprint;
}
function fingerprintProjectInputDirectory(location, readDirectory) {
    try {
        const entries = readDirectory(location, { withFileTypes: true })
            .map((entry) => {
            const kind = entry.isDirectory()
                ? "directory"
                : entry.isFile()
                    ? "file"
                    : entry.isSymbolicLink()
                        ? "symlink"
                        : "other";
            let target = "";
            if (entry.isSymbolicLink()) {
                try {
                    target = node_fs_1.default.readlinkSync(node_path_1.default.join(location, entry.name));
                }
                catch {
                    target = "<unreadable>";
                }
            }
            return entry.name + "\0" + kind + "\0" + target;
        })
            .sort();
        return node_crypto_1.default.createHash("sha256").update(entries.join("\0")).digest("hex");
    }
    catch {
        return "";
    }
}
function compileProjectInputGlob(pattern, identities) {
    const root = identities.resolve((0, literalGlobRoot_1.literalGlobRoot)(pattern));
    const sensitive = identities.caseSensitive(root.path);
    const patternParts = node_path_1.default
        .relative(root.path, identities.resolve(pattern).path)
        .split(node_path_1.default.sep);
    const hasGlobstar = patternParts.includes("**");
    return {
        caseInsensitive: sensitive !== true
            ? patternParts.map((segment) => compileProjectInputGlobSegment(segment.toLowerCase()))
            : undefined,
        caseSensitive: sensitive !== false
            ? patternParts.map(compileProjectInputGlobSegment)
            : undefined,
        hasGlobstar,
        rootKey: root.key,
        rootPath: root.path,
        sensitive,
    };
}
function matchesCompiledProjectInputGlob(compiled, candidate) {
    if (!(0, isProjectInputPathIdentityWithin_1.isProjectInputPathIdentityWithin)(compiled.rootKey, candidate.key))
        return false;
    const candidateParts = node_path_1.default
        .relative(compiled.rootPath, candidate.path)
        .split(node_path_1.default.sep);
    return matchesCompiledGlobParts(compiled, candidateParts);
}
function matchesCompiledGlobParts(compiled, candidateParts) {
    // Unknown capability is an observation-routing question, not an identity
    // proof: admit either interpretation so an unproven case policy cannot hide
    // a possible declared input. The resolver retains distinct physical keys.
    if (compiled.caseSensitive !== undefined &&
        matchCompiledProjectInputGlobParts(compiled.caseSensitive, candidateParts, compiled.hasGlobstar))
        return true;
    if (compiled.caseInsensitive !== undefined &&
        matchCompiledProjectInputGlobParts(compiled.caseInsensitive, candidateParts.map((segment) => segment.toLowerCase()), compiled.hasGlobstar))
        return true;
    return false;
}
function prefixSegmentsMatch(prefix, prefixLower, rootSensitive, parts, length) {
    if (length === 0)
        return true;
    if (rootSensitive !== false) {
        let exact = true;
        for (let index = 0; index < length; index++) {
            if (prefix[index] !== parts[index]) {
                exact = false;
                break;
            }
        }
        if (exact)
            return true;
    }
    if (prefixLower !== undefined) {
        for (let index = 0; index < length; index++) {
            if (prefixLower[index] !== parts[index].toLowerCase())
                return false;
        }
        return true;
    }
    return false;
}
function globMayMatchBelow(compiled, prefix, prefixLower, rootSensitive, dirParts) {
    if (dirParts.length <= prefix.length) {
        return prefixSegmentsMatch(prefix, prefixLower, rootSensitive, dirParts, dirParts.length);
    }
    if (!prefixSegmentsMatch(prefix, prefixLower, rootSensitive, dirParts, prefix.length))
        return false;
    const subParts = prefix.length === 0 ? dirParts : dirParts.slice(prefix.length);
    if (compiled.caseSensitive !== undefined &&
        compiledGlobMayMatchBelow(compiled.caseSensitive, subParts))
        return true;
    if (compiled.caseInsensitive !== undefined &&
        compiledGlobMayMatchBelow(compiled.caseInsensitive, subParts.map((segment) => segment.toLowerCase())))
        return true;
    return false;
}
function globMatchesRelative(compiled, prefix, prefixLower, rootSensitive, fileParts) {
    if (fileParts.length <= prefix.length)
        return false;
    if (!prefixSegmentsMatch(prefix, prefixLower, rootSensitive, fileParts, prefix.length))
        return false;
    const subParts = prefix.length === 0 ? fileParts : fileParts.slice(prefix.length);
    return matchesCompiledGlobParts(compiled, subParts);
}
function compiledGlobMayMatchBelow(pattern, dirParts) {
    const visit = (patternIndex, dirIndex) => {
        if (dirIndex === dirParts.length)
            return patternIndex < pattern.length;
        if (patternIndex === pattern.length)
            return false;
        const segment = pattern[patternIndex];
        if (segment.kind === "globstar")
            return true;
        return (matchCompiledGlobSegment(segment, dirParts[dirIndex]) &&
            visit(patternIndex + 1, dirIndex + 1));
    };
    return visit(0, 0);
}
function matchCompiledProjectInputGlobParts(pattern, candidate, hasGlobstar) {
    if (!hasGlobstar) {
        if (pattern.length !== candidate.length)
            return false;
        for (let index = 0; index < pattern.length; index++) {
            if (!matchCompiledGlobSegment(pattern[index], candidate[index]))
                return false;
        }
        return true;
    }
    const stride = candidate.length + 1;
    const memo = new Map();
    const visit = (patternIndex, candidateIndex) => {
        const key = patternIndex * stride + candidateIndex;
        const cached = memo.get(key);
        if (cached !== undefined)
            return cached;
        let matched;
        if (patternIndex === pattern.length) {
            matched = candidateIndex === candidate.length;
        }
        else if (pattern[patternIndex].kind === "globstar") {
            matched =
                visit(patternIndex + 1, candidateIndex) ||
                    (candidateIndex !== candidate.length &&
                        visit(patternIndex, candidateIndex + 1));
        }
        else {
            matched =
                candidateIndex !== candidate.length &&
                    matchCompiledGlobSegment(pattern[patternIndex], candidate[candidateIndex]) &&
                    visit(patternIndex + 1, candidateIndex + 1);
        }
        memo.set(key, matched);
        return matched;
    };
    return visit(0, 0);
}
function compileProjectInputGlobSegment(pattern) {
    if (pattern === "**")
        return { kind: "globstar" };
    if (!pattern.includes("*") && !pattern.includes("?")) {
        return { kind: "literal", value: pattern };
    }
    let source = "^";
    for (const char of pattern) {
        if (char === "*")
            source += ".*";
        else if (char === "?")
            source += ".";
        else
            source += char.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
    }
    return { kind: "regex", regex: new RegExp(`${source}$`, "u") };
}
function matchCompiledGlobSegment(segment, candidate) {
    if (segment.kind === "literal")
        return segment.value === candidate;
    if (segment.kind === "regex")
        return segment.regex.test(candidate);
    return true;
}
function arraysEqual(left, right) {
    return (left.length === right.length && left.every((value, i) => value === right[i]));
}
function isRecord(value) {
    return typeof value === "object" && value !== null;
}
/**
 * What a plugin build keys a plugin input on: the digest of the files its build
 * reads from a source directory (`pluginSourceDigest`), or a file's bytes. An
 * input that cannot be read has a state of its own, so the change that made it
 * unreadable is reported and the build names the failure. A directory's digest
 * comes from the load's record store while the selected files' metadata holds
 * there (#1728), and from the files otherwise.
 */
function pluginInputState(input, identities) {
    try {
        if (!WatchPaths_1.WatchPaths.isDirectory(input))
            return `file:${fingerprintProjectInputFile(input)}`;
        const physical = node_fs_1.default.realpathSync.native(input);
        const bytes = physical.includes("\uFFFD")
            ? pluginWatchBytePath(input)
            : undefined;
        return JSON.stringify([
            "directory",
            bytes === undefined ? physical : ["byte", bytes.toString("hex")],
            PluginContentIdentities_1.PluginContentIdentities.sourceDirectory(identities, bytes === undefined ? physical : input),
        ]);
    }
    catch (error) {
        return `unreadable:${error instanceof Error ? error.message : String(error)}`;
    }
}
/**
 * Resolve the spelling a filesystem watcher must be registered under.
 *
 * A watch declaration keeps its lexical spelling, because classification,
 * containment, and notification are all expressed in the caller's own paths.
 * The backend needs the canonical spelling instead. libuv stores the directory
 * string it was handed, expands each delivered event that still exists on disk
 * to its long path, and then requires the stored string to be that expansion's
 * prefix. A short (8.3) component makes the two disagree, and the resulting
 * assertion aborts the whole process (libuv issue 5010; upstream now returns an
 * error instead, but the bundled libuv every supported Node ships still
 * asserts). `os.tmpdir()` routinely yields such a path, so ordinary projects
 * reach it, not only tests. macOS matches events against the watched path
 * resolved through symlinks, so `/var` and `/private/var` must not be mixed
 * either. Resolving here keeps every backend comparing two canonical spellings
 * while callers keep resolving events against what they declared.
 */
function watcherRegistrationPath(location) {
    try {
        return node_fs_1.default.realpathSync.native?.(location) ?? node_fs_1.default.realpathSync(location);
    }
    catch {
        // A vanished target makes fs.watch throw anyway, which syncWatchers already
        // routes to the error path; an unreadable ancestor is better watched under
        // its declared spelling than not watched at all.
        return location;
    }
}
//# sourceMappingURL=WatchTopology.js.map