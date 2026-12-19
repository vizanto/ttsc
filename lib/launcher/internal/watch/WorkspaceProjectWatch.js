"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkspaceProjectWatch = void 0;
const node_path_1 = __importDefault(require("node:path"));
const ResidentCheckWatchSession_1 = require("../../../compiler/internal/build/ResidentCheckWatchSession");
const runBuild_1 = require("../../../compiler/internal/build/runBuild");
const withWorkspaceInputFiles_1 = require("../../../compiler/internal/build/withWorkspaceInputFiles");
const PendingResidentCheckWatchChanges_1 = require("../PendingResidentCheckWatchChanges");
const createWorkspaceProjectChecks_1 = require("../createWorkspaceProjectChecks");
const AsyncWatchTopology_1 = require("./AsyncWatchTopology");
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
class WorkspaceProjectWatch {
    options;
    callbacks;
    operations;
    units = new Map();
    reached = new Set();
    closed = false;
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
    constructor(options, callbacks, operations = {
        check: runBuild_1.runBuild,
        checkAsync: runBuild_1.runBuild.async,
        createSession: () => new ResidentCheckWatchSession_1.ResidentCheckWatchSession(options.residentCheckProcesses),
        createTopology: (options, callbacks) => new AsyncWatchTopology_1.AsyncWatchTopology(options, callbacks),
    }) {
        this.options = options;
        this.callbacks = callbacks;
        this.operations = operations;
    }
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
    checks() {
        return (0, createWorkspaceProjectChecks_1.createWorkspaceProjectChecks)(this.options, (config, enqueue) => this.check(config, enqueue));
    }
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
    checksAsync() {
        return createWorkspaceProjectChecks_1.createWorkspaceProjectChecks.async((config, enqueue) => this.checkAsync(config, enqueue), () => this.closed);
    }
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
    async settle(complete = true) {
        if (this.closed)
            return;
        const reached = this.reached;
        this.reached = new Set();
        for (const [config, unit] of [...this.units]) {
            if (this.closed)
                return;
            if (complete && !reached.has(config)) {
                this.units.delete(config);
                await unit.topology
                    ?.close()
                    .catch((error) => this.callbacks.onError(config, error));
                await unit.session
                    ?.close()
                    .catch((error) => this.callbacks.onError(config, error));
            }
        }
        for (const config of reached) {
            if (this.closed)
                return;
            const unit = this.units.get(config);
            const membership = unit?.membership;
            if (unit !== undefined && membership !== undefined) {
                unit.membership = undefined;
                // The check's own Program stands in for a second listing (#1865); the
                // worker applies it only at the revision the check saw, and a
                // membership change since then already marked the project.
                const topology = unit.topology;
                // A listing in place of a report reads the current state, so only a
                // report needs the revision the check saw.
                if (topology !== undefined &&
                    (membership.programFiles === undefined ||
                        topology.membershipRevision === membership.revision))
                    try {
                        await topology.refresh(true, membership.programFiles, membership.revision, membership.failed === true ? "reportFailed" : undefined);
                    }
                    catch (error) {
                        if (this.closed)
                            return;
                        unit.dirty = true;
                        unit.pending.push(undefined, true);
                        this.callbacks.onError(config, error);
                    }
                if (this.closed)
                    return;
            }
            const captured = unit?.captured;
            if (unit === undefined || captured === undefined)
                continue;
            unit.captured = undefined;
            try {
                const fresh = unit.topology === undefined;
                const topology = unit.topology ?? this.createTopology(config, unit);
                if (fresh) {
                    await topology.refresh(false);
                    if (this.closed)
                        return;
                    unit.listed = true;
                }
                const republished = await this.publish(unit, captured);
                if (this.closed)
                    return;
                // A membership change since the check already marked the project; the
                // worker applies the report only at the revision the check saw.
                if (!fresh && topology.membershipRevision === unit.revision) {
                    await topology.refresh(true, unit.programFiles, unit.revision);
                    if (this.closed)
                        return;
                    // A watch whose registration was refused now lists, so the next
                    // resident check publishes through it again (#2012).
                    if (this.operations.createSession !== undefined)
                        unit.listed = true;
                }
                if (fresh || republished) {
                    await this.verify(config, unit);
                    if (this.closed)
                        return;
                }
            }
            catch (error) {
                if (this.closed)
                    return;
                // Without a registered watch, only a fresh reload can stand for it:
                // edits (including config edits) may have landed while unwatched, so
                // an empty resident delta must not reuse a stale Program.
                unit.dirty = true;
                unit.pending.push(undefined, true);
                this.callbacks.onError(config, error);
            }
        }
    }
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
    async whenIdle() {
        await Promise.all([...this.units.values()].map((unit) => unit.topology?.whenIdle()));
    }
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
    async close() {
        this.closed = true;
        const units = [...this.units.values()];
        this.units.clear();
        this.reached.clear();
        const results = await Promise.allSettled(units.flatMap((unit) => [unit.topology?.close(), unit.session?.close()]));
        const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
        if (errors.length !== 0)
            throw new AggregateError(errors, "ttsc: workspace project watch shutdown failed");
    }
    check(config, enqueue) {
        if (this.closed)
            throw new Error("ttsc: workspace project watch closed");
        this.reached.add(config);
        let unit = this.units.get(config);
        if (unit === undefined) {
            unit = {
                delegated: [],
                dirty: true,
                pending: new PendingResidentCheckWatchChanges_1.PendingResidentCheckWatchChanges(),
            };
            this.units.set(config, unit);
        }
        if (!unit.dirty && unit.result !== undefined) {
            if (unit.delegated.length !== 0)
                enqueue(config, unit.delegated, unit.owner);
            return unit.result;
        }
        // A notification for an edit made during this check marks it again.
        unit.dirty = false;
        unit.pending.take();
        unit.revision = unit.topology?.membershipRevision;
        const observed = this.observe(config);
        let result;
        try {
            result = this.operations.check(observed.options);
        }
        catch (error) {
            unit.dirty = true;
            unit.pending.push(undefined, true);
            // No report follows, so `settle` lists a watched project whose
            // registration still waits for one; the next check reads what this
            // one missed.
            if (unit.topology !== undefined)
                unit.membership = { failed: true, revision: unit.revision };
            throw error;
        }
        // A sync check bypassed any existing resident session and drained its
        // pending deltas, so force a reload if a later async cycle resumes it.
        if (unit.session !== undefined)
            unit.pending.push(undefined, true);
        Object.assign(unit, observed.record(), {
            programFiles: result.programFiles,
            result,
        });
        if (unit.delegated.length !== 0)
            enqueue(config, unit.delegated, unit.owner);
        return result;
    }
    async checkAsync(config, enqueue) {
        if (this.closed)
            throw new Error("ttsc: workspace project watch closed");
        this.reached.add(config);
        let unit = this.units.get(config);
        if (unit === undefined) {
            unit = {
                delegated: [],
                dirty: true,
                pending: new PendingResidentCheckWatchChanges_1.PendingResidentCheckWatchChanges(),
            };
            this.units.set(config, unit);
        }
        if (!unit.dirty && unit.result !== undefined) {
            if (unit.delegated.length !== 0)
                enqueue(config, unit.delegated, unit.owner);
            return unit.result;
        }
        // A resident session publishes through a watch registered before it reads,
        // as the consumer's own watch does, which leaves no registration window
        // for a second check to close (#2012). The one-shot lane cannot prove the
        // workspace-ownership inputs it consulted, so `settle` registers it.
        const registration = unit.topology === undefined && this.operations.createSession !== undefined
            ? await this.register(config, unit)
            : undefined;
        if (this.closed)
            throw new Error("ttsc: workspace project watch closed");
        // Taken after registration: a notification delivered before the listing
        // replied describes state this check reads anyway.
        unit.dirty = false;
        const change = unit.pending.take();
        const revision = unit.topology?.membershipRevision;
        unit.revision = revision;
        // Every resident check of a listed project publishes through its watch,
        // not only the first: a captured publication would reach `settle`, whose
        // key comparison can start a reloading verification per cycle (#2012).
        const direct = this.operations.createSession !== undefined && unit.listed === true;
        const observed = this.observe(config, direct ? unit : undefined);
        let result;
        try {
            result = await this.runUnitCheck(unit, observed.options, change);
        }
        catch (error) {
            if (!this.closed) {
                unit.dirty = true;
                unit.pending.push(undefined, true);
                // A check that threw reported no membership, so `settle` lists a
                // watched project whose registration still waits for a report (#2016).
                if (unit.topology !== undefined)
                    unit.membership = { failed: true, revision };
            }
            throw error;
        }
        if (this.closed)
            throw new Error("ttsc: workspace project watch closed");
        Object.assign(unit, observed.record(), {
            programFiles: result.programFiles,
            result,
        });
        if (registration === "refused") {
            // Without a registered watch, only a fresh reload can stand for it, and
            // settle publishes nothing to a topology whose registration failed. The next
            // cycle runs that reload; the refused watch is not registered again.
            unit.captured = undefined;
            unit.dirty = true;
            unit.pending.push(undefined, true);
            this.callbacks.onChange();
        }
        else if (direct) {
            // `settle` hands the watch this check's Program after the cycle's output,
            // as the consumer's watch does, so no sibling check waits for it.
            unit.membership = { programFiles: result.programFiles, revision };
        }
        if (unit.delegated.length !== 0)
            enqueue(config, unit.delegated, unit.owner);
        return result;
    }
    /**
     * Create a new project's watch and register it before its first check, whose
     * report answers the project's first membership.
     *
     * @returns Whether the watch registered; a refusal is reported here and
     *   leaves the topology for later cycles to publish to.
     */
    async register(config, unit) {
        try {
            // The check that follows reads every directory after this registration
            // and reports its membership, which answers the root project in place of
            // a listing before and after it (#2016).
            await this.createTopology(config, unit).refresh(false, undefined, undefined, "reportFollows");
            unit.listed = true;
            return "watched";
        }
        catch (error) {
            if (!this.closed)
                this.callbacks.onError(config, error);
            return "refused";
        }
    }
    /** Create a project's watch and attach it to the project. */
    createTopology(config, unit) {
        return (unit.topology = this.operations.createTopology({
            cacheDir: this.options.cacheDir,
            cwd: node_path_1.default.dirname(config),
            emit: false,
            files: [],
            tsconfig: config,
        }, this.topologyCallbacks(unit)));
    }
    runUnitCheck(unit, options, change) {
        if (this.closed)
            throw new Error("ttsc: workspace project watch closed");
        if (this.operations.createSession !== undefined) {
            unit.session ??= this.operations.createSession();
            return unit.session.run(options, change);
        }
        return this.operations.checkAsync(options);
    }
    /** Check a newly watched or republished project again, off the cycle. */
    async verify(config, unit) {
        if (this.closed || unit.dirty)
            return;
        const revision = unit.topology?.membershipRevision;
        const observed = this.observe(config);
        // An edit that landed before watchers registered produced no path delta
        // and may have touched tsconfig, plugin config or plugin contributors, so
        // reload the resident session to re-resolve and re-read from disk.
        const result = await this.runUnitCheck(unit, observed.options, {
            reload: true,
        });
        if (this.closed || this.units.get(config) !== unit || unit.dirty)
            return;
        const record = observed.record();
        if (record.captured !== undefined) {
            await this.publish(unit, record.captured);
            if (this.closed || this.units.get(config) !== unit || unit.dirty)
                return;
        }
        const programFilesChanged = result.programFiles !== undefined &&
            !sameStringList(result.programFiles, unit.programFiles);
        const resultChanged = unit.result === undefined ||
            result.status !== unit.result.status ||
            result.stdout !== unit.result.stdout ||
            result.stderr !== unit.result.stderr ||
            record.delegated.join("\n") !== unit.delegated.join("\n");
        if (resultChanged) {
            Object.assign(unit, record, {
                captured: undefined,
                programFiles: result.programFiles,
                result,
            });
        }
        else if (programFilesChanged) {
            unit.programFiles = result.programFiles;
        }
        if (programFilesChanged &&
            unit.topology !== undefined &&
            unit.topology.membershipRevision === revision) {
            await unit.topology.refresh(true, result.programFiles, revision);
            if (this.closed)
                return;
        }
        if (resultChanged)
            this.callbacks.onChange();
    }
    /**
     * One delegated check's options, recording what it reports.
     *
     * @param config The project's config.
     * @param watched The project, when its registered watch receives the check's
     *   inputs before the check reads them; otherwise they are captured for
     *   `settle` to publish.
     */
    observe(config, watched) {
        let delegated = [];
        let owner;
        const captured = {};
        const topology = watched?.topology;
        const handlers = watched === undefined || topology === undefined
            ? {
                onProjectInputs: (snapshot) => {
                    captured.projectInputs = snapshot;
                },
                onWatchInputs: ((...inputs) => {
                    captured.watchInputs = inputs;
                }),
                onWorkspaceInputs: (inputs) => {
                    captured.workspaceInputs = inputs;
                },
            }
            : this.publication(watched, topology);
        return {
            options: {
                cacheDir: this.options.cacheDir,
                checkers: this.options.checkers,
                checkWorkspaceProjects: (_, configs, ownerConfig) => {
                    delegated = configs;
                    owner = ownerConfig;
                    return { diagnostics: [], status: 0, stderr: "", stdout: "" };
                },
                cwd: node_path_1.default.dirname(config),
                emit: false,
                ...handlers,
                quiet: true,
                // The check's Program answers its watch's membership (#1865).
                reportProgramFiles: true,
                singleThreaded: this.options.singleThreaded,
                tsconfig: config,
            },
            record: () => ({
                captured: watched === undefined ? captured : undefined,
                delegated,
                owner,
            }),
        };
    }
    /**
     * A resident check's handlers publishing straight to its project's watch.
     *
     * Each publication completes before the check reads what it covers, as the
     * consumer's own watch publishes (#2012). The session itself merges and
     * proves the workspace-ownership inputs it consulted, and reports a stale one
     * through `onStaleWatchInputs`. Each publication is recorded under the key
     * `publish` compares, so a later cycle republishes only a moved input.
     */
    publication(unit, topology) {
        return {
            onProjectInputs: async (snapshot) => {
                await topology.setProjectInputs(snapshot);
                unit.published = {
                    ...unit.published,
                    projectInputs: snapshot,
                    projectInputsKey: JSON.stringify(snapshot),
                };
            },
            onStaleWatchInputs: () => this.changed(unit),
            onWatchInputs: (async (...inputs) => {
                await topology.setExtraInputs(...inputs);
                unit.published = {
                    ...unit.published,
                    watchInputsKey: JSON.stringify(inputs[0]),
                };
            }),
        };
    }
    /** Publish a check's inputs to its project's watch; tell whether they moved. */
    async publish(unit, captured) {
        const topology = unit.topology;
        if (topology === undefined)
            return false;
        let moved = false;
        const files = Object.keys(captured.workspaceInputs ?? {}).sort();
        // A prepared check always reports its project's inputs, possibly none; a
        // check that failed before preparation keeps the last ones watched.
        const snapshot = captured.projectInputs ?? unit.published?.projectInputs;
        if (snapshot !== undefined) {
            const merged = (0, withWorkspaceInputFiles_1.withWorkspaceInputFiles)(snapshot, files);
            const key = JSON.stringify(merged);
            if (key !== unit.published?.projectInputsKey) {
                await topology.setProjectInputs(merged);
                if (this.closed)
                    return false;
                unit.published = {
                    ...unit.published,
                    projectInputs: snapshot,
                    projectInputsKey: key,
                };
                moved = true;
            }
        }
        if (captured.watchInputs !== undefined) {
            const key = JSON.stringify(captured.watchInputs[0]);
            if (key !== unit.published?.watchInputsKey) {
                await topology.setExtraInputs(...captured.watchInputs);
                if (this.closed)
                    return false;
                unit.published = { ...unit.published, watchInputsKey: key };
                moved = true;
            }
        }
        return moved;
    }
    topologyCallbacks(unit) {
        return {
            onError: (location, error) => this.callbacks.onError(location, error),
            onFailure: (error) => this.callbacks.onFailure(error),
            onInputChange: (change) => this.changed(unit, change, false),
            onProjectInputWatchUnavailable: (roots) => this.callbacks.onProjectInputWatchUnavailable?.(roots),
            onTopologyChange: () => this.changed(unit, undefined, true),
        };
    }
    /** Mark a project changed and request a cycle. */
    changed(unit, change, reload = false) {
        if (this.closed)
            return;
        unit.pending.push(change, reload);
        unit.dirty = true;
        this.callbacks.onChange();
    }
}
exports.WorkspaceProjectWatch = WorkspaceProjectWatch;
function sameStringList(left, right) {
    if (left === right)
        return true;
    if (left === undefined || right === undefined)
        return false;
    return (left.length === right.length &&
        left.every((value, index) => value === right[index]));
}
//# sourceMappingURL=WorkspaceProjectWatch.js.map