"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoBuildCacheCoordination = void 0;
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_worker_threads_1 = require("node:worker_threads");
const E2ETrace_1 = require("../../../internal/E2ETrace");
const HeldTerminationSignals_1 = require("../../../internal/HeldTerminationSignals");
const OwnedSynchronousProcess_1 = require("../../../internal/OwnedSynchronousProcess");
const SourceNativeRetirement_1 = require("../../../internal/SourceNativeRetirement");
const SourceBuildCacheLayout_1 = require("./SourceBuildCacheLayout");
/**
 * Coordination between Go builds that use ttsc's own Go object cache and the
 * opportunistic pruning of that cache.
 *
 * Coordinated build and admitted maintenance attempts publish records in
 * private cache directories and attempt heartbeat startup. Pruning skips the
 * cohort a live build may still read, and an abandoned record expires after a
 * grace period (one hour for builds, one minute for maintenance). Byte-read
 * failure still permits age-based expiry when metadata is readable; unknown age
 * or failed clock-skew repair defers pruning conservatively. This is
 * opportunistic coordination rather than an absolute proof that every abandoned
 * record can be reclaimed.
 *
 * Scoped native boundaries add independent guards: their exact build leases
 * survive age/PID-based collection until qualified closure. Shared cache guards
 * prevent eviction and clean without serializing independent builders.
 * Maintenance freshness remains separate so an old maintenance record cannot
 * block concurrent builds indefinitely under an unrelated native guard.
 *
 * Age-based expiry for unguarded records assumes a running task can keep its
 * heartbeat fresh. A prolonged suspension or failed heartbeat after startup can
 * outlast the grace; elapsed time alone does not prove that its Go process has
 * ended.
 *
 * @evidence contracts/common.md#principled-implementation Exact scoped native guards supersede build-lease expiry until certified closure while shared Go admission remains concurrent. Published completion and refreshed mtimes implement task policy: build grace is one hour and maintenance grace one minute. Unknown metadata age defers pruning, while unreadable bytes can still expire by observed age; grace expiry is not process-absence proof after heartbeat failure.
 * @evidence contracts/common.md#clear-and-simple-design Root validation, task publication and collection form one coordination boundary used by builders and maintenance.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Time windows are documented coordination policy; worker/process alternatives address actual synchronous-build and native spawn constraints rather than known fixtures.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains lease purpose and conservative unreadable/clock-skew limits; function and member comments describe release and startup outcomes.
 * @evidence contracts/portability.md#os-neutral-implementation Native filesystem metadata and Node worker/process APIs provide the boundary without assuming an OS's case policy.
 *
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace groups member-owned processing strategies and performs no scan itself.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Namespace membership establishes no computed-result identity.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Actual records and workers are owned by create/finish operations rather than the namespace declaration.
 */
var GoBuildCacheCoordination;
(function (GoBuildCacheCoordination) {
    /** Directory of the cache holding one record per running Go build. */
    GoBuildCacheCoordination.GO_BUILD_CACHE_LEASE_DIR = ".ttsc-build-leases";
    /** Directory of the cache holding one record per running maintenance pass. */
    GoBuildCacheCoordination.GO_BUILD_CACHE_MAINTENANCE_DIR = ".ttsc-maintenance";
    const GO_BUILD_CACHE_COORDINATION_STALE_MS = 60 * 60 * 1000;
    const GO_BUILD_CACHE_MAINTENANCE_STALE_MS = 60 * 1000;
    const GO_BUILD_CACHE_COORDINATION_CLOCK_SKEW_MS = 5 * 60 * 1000;
    const GO_BUILD_CACHE_COORDINATION_HEARTBEAT_MS = 5_000;
    /**
     * Create the owned Go cache and return its observed physical directory
     * spelling.
     *
     * The leaf may be user-controlled inside `node_modules/.cache`; accepting a
     * symlink or junction there would let LRU deletion escape into an arbitrary
     * two-hex directory. Returning the canonical spelling also keeps the build,
     * leases, and maintenance address that spelling if an ancestor alias moves.
     * These sequential observations do not retain a directory handle or prevent
     * later physical-path replacement.
     *
     * @evidence contracts/common.md#principled-implementation lstat rejects aliased leaves and physical parent validation confines the returned Go root to its resolved parent before deletion or builds use it.
     * @evidence contracts/common.md#clear-and-simple-design Validation returns one physical spelling or throws, so consumers do not carry partially safe paths.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Native filesystem facts establish ownership boundaries, not guessed cache names or foreign API mutation.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain project-controlled leaf risk, ancestor-alias spelling resolution and the absence of a retained directory handle.
     * @evidence contracts/portability.md#os-neutral-implementation Native realpath/lstat preserve actual identity; no Windows-name check supplies volume case semantics.
     * @evidence contracts/performance.md#efficient-algorithms Fixed metadata calls validate the leaf; path resolution and recursive creation scale with ancestor depth.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Mutable aliases are checked per operation rather than cached without an invalidation witness.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Validation opens no persistent handle and owns no cache entries.
     */
    function canonicalGoBuildCacheRoot(root) {
        node_fs_1.default.mkdirSync(root, { recursive: true });
        const physicalParent = node_fs_1.default.realpathSync.native(node_path_1.default.dirname(root));
        const stats = node_fs_1.default.lstatSync(root);
        if (!stats.isDirectory() || stats.isSymbolicLink()) {
            throw new Error(`ttsc: unsafe Go build cache root: ${root}`);
        }
        const physicalRoot = node_fs_1.default.realpathSync.native(root);
        if (node_path_1.default.dirname(physicalRoot) !== physicalParent) {
            throw new Error(`ttsc: Go build cache root escaped its parent: ${root}`);
        }
        return physicalRoot;
    }
    GoBuildCacheCoordination.canonicalGoBuildCacheRoot = canonicalGoBuildCacheRoot;
    /**
     * Publish an `active` record for this process in the coordination directory
     * `directoryName` of the cache at `root`.
     *
     * @evidence contracts/common.md#principled-implementation A random process-qualified record distinguishes concurrent tasks, atomic metadata publishes active/complete states and terminal finish prevents restart.
     * @evidence contracts/common.md#clear-and-simple-design Returned callbacks close over exactly one record, heartbeat and terminal flag rather than a global task registry.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Random uniqueness and completion-before-unlink address real concurrent publication and cleanup failures; no consumer identity is privileged.
     * @evidence contracts/common.md#meaningful-documentation Native type/member comments describe ownership and release semantics while the factory identifies the publication location.
     * @evidence contracts/portability.md#os-neutral-implementation Native path, hostname and atomic entry publication identify the local task without assuming PID meaning on another host.
     * @evidence contracts/performance.md#efficient-algorithms Publication validates native coordination paths and atomically writes one host/PID/status record, with path/JSON-byte costs. Startup is lazy and shares the stored capability; it includes worker construction or child launch/readiness observations rather than just record writes.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A task lease is not a cached build answer; producer identity and lock sharing belong to the build owner.
     *
     * @evidence contracts/performance.md#bound-retention-and-release-resources The caller receives one record and lazy refresher capability and must call finish after its synchronous task. Termination and actual exit/close are tracked for opted-in owners to join after synchronous work; ordinary callers request termination without joining. Failed startup can overlap fallback; scoped unknown native closure retains the exact lease without age expiry, while unguarded failed completion/removal follows age/uncertainty policy. This factory imposes no cross-task population bound.
     */
    function createGoBuildCacheCoordinationRecord(root, directoryName) {
        const directory = goBuildCacheCoordinationDirectory(root, directoryName, true);
        const record = node_path_1.default.join(directory, `${process.pid}-${node_crypto_1.default.randomBytes(16).toString("hex")}.json`);
        const metadata = {
            directoryName,
            hostname: node_os_1.default.hostname(),
            pid: process.pid,
            startedAt: Date.now(),
        };
        writeGoBuildCacheCoordinationRecord(record, metadata, "active");
        if (directoryName === GoBuildCacheCoordination.GO_BUILD_CACHE_LEASE_DIR)
            SourceNativeRetirement_1.SourceNativeRetirement.register({
                fenceRoot: root,
                retainedPaths: [root, record],
                generation: node_path_1.default.basename(record),
            });
        let heartbeat;
        let finished = false;
        return {
            file: record,
            finish: () => {
                if (finished)
                    return;
                finished = true;
                try {
                    heartbeat?.stop();
                }
                catch (error) {
                    trackGoBuildCacheRetirement(Promise.reject(error));
                    // Native termination failure must not skip completion publication.
                }
                heartbeat = undefined;
                SourceNativeRetirement_1.SourceNativeRetirement.release(() => {
                    SourceNativeRetirement_1.SourceNativeRetirement.assertReleasable(root, node_path_1.default.basename(record));
                    // A failed unlink must not leave a completed task looking active until
                    // its stale timeout. Persist completion first; collectors discard it.
                    try {
                        writeGoBuildCacheCoordinationRecord(record, metadata, "complete");
                    }
                    catch { }
                    try {
                        node_fs_1.default.rmSync(record, { force: true });
                    }
                    catch { }
                    SourceNativeRetirement_1.SourceNativeRetirement.forget(root, node_path_1.default.basename(record));
                });
            },
            startHeartbeat: () => {
                if (finished)
                    return false;
                heartbeat ??= startGoBuildCacheHeartbeat(record);
                return heartbeat !== undefined;
            },
        };
    }
    GoBuildCacheCoordination.createGoBuildCacheCoordinationRecord = createGoBuildCacheCoordinationRecord;
    /** Publish a complete coordination state through the shared atomic writer. */
    function writeGoBuildCacheCoordinationRecord(file, metadata, status) {
        SourceBuildCacheLayout_1.SourceBuildCacheLayout.replaceCacheMetadataFile(file, `${JSON.stringify({ ...metadata, status, version: 1 })}\n`);
    }
    /**
     * Refresh one synchronous task independently of the blocked parent thread.
     *
     * Initialization is acknowledged before success. Later inaccessible record
     * writes can still stop freshness, so collection retains its conservative
     * grace and uncertainty policy rather than claiming perfect liveness.
     */
    function startGoBuildCacheHeartbeat(file) {
        const control = new SharedArrayBuffer(4);
        const state = new Int32Array(control);
        try {
            const worker = new node_worker_threads_1.Worker([
                'const fs = process.getBuiltinModule("node:fs");',
                'const { workerData } = process.getBuiltinModule("node:worker_threads");',
                "const state = new Int32Array(workerData.control);",
                "Atomics.store(state, 0, 1);",
                "Atomics.notify(state, 0);",
                "for (;;) {",
                "  const result = Atomics.wait(state, 0, 1, workerData.interval);",
                '  if (result !== "timed-out" || Atomics.load(state, 0) !== 1) break;',
                "  try {",
                "    const now = new Date();",
                "    fs.utimesSync(workerData.file, now, now);",
                "  } catch {}",
                "}",
            ].join("\n"), {
                eval: true,
                workerData: {
                    control,
                    file,
                    interval: GO_BUILD_CACHE_COORDINATION_HEARTBEAT_MS,
                },
            });
            const owned = OwnedSynchronousProcess_1.OwnedSynchronousProcess.track(new Promise((resolve) => worker.once("exit", () => resolve())));
            worker.on("error", () => {
                Atomics.store(state, 0, 2);
                Atomics.notify(state, 0);
            });
            if (!owned)
                worker.unref();
            HeldTerminationSignals_1.HeldTerminationSignals.wait(state, 0, 0, GO_BUILD_CACHE_COORDINATION_HEARTBEAT_MS);
            if (Atomics.load(state, 0) === 1) {
                return {
                    stop: () => {
                        Atomics.store(state, 0, 2);
                        Atomics.notify(state, 0);
                        retireGoBuildCacheWorker(worker);
                    },
                };
            }
            Atomics.store(state, 0, 2);
            Atomics.notify(state, 0);
            retireGoBuildCacheWorker(worker);
        }
        catch { }
        // Node's permission model can deny Worker construction while still allowing
        // the child process required for `go build`. The fallback inherits only the
        // low standard descriptors and checks its parent PID. An IPC channel would
        // allocate another high descriptor and recreate Darwin's spawn EBADF limit.
        // A dead parent that nobody collects stays a zombie and still answers
        // signal zero, but POSIX reparents the heartbeat when its parent exits, so
        // a changed parent id ends it as well; Windows never reparents.
        const ready = `${file}.heartbeat-${node_crypto_1.default.randomBytes(16).toString("hex")}`;
        let heartbeatChild;
        try {
            const heartbeatArgs = [
                "-e",
                [
                    'const fs = require("node:fs");',
                    "const file = process.argv[1];",
                    "const interval = Number(process.argv[2]);",
                    "const parent = Number(process.argv[3]);",
                    "const ready = process.argv[4];",
                    "const timer = setInterval(() => {",
                    "  try { if (process.ppid !== parent) throw 0; process.kill(parent, 0); } catch { clearInterval(timer); process.exit(0); }",
                    "  try {",
                    '    if (JSON.parse(fs.readFileSync(file, "utf8")).status === "complete") {',
                    "      clearInterval(timer); process.exit(0);",
                    "    }",
                    "    const now = new Date();",
                    "    fs.utimesSync(file, now, now);",
                    '  } catch (error) { if (error.code === "ENOENT") { clearInterval(timer); process.exit(0); } }',
                    "}, interval);",
                    'try { fs.writeFileSync(ready, "ready", { flag: "wx" }); }',
                    "catch { clearInterval(timer); process.exit(1); }",
                ].join("\n"),
                file,
                String(GO_BUILD_CACHE_COORDINATION_HEARTBEAT_MS),
                String(process.pid),
                ready,
            ];
            const trace = E2ETrace_1.E2ETrace.begin(process.execPath, heartbeatArgs, {}, "go-cache-heartbeat");
            const child = (0, node_child_process_1.spawn)(process.execPath, heartbeatArgs, {
                stdio: [0, 1, 2],
                windowsHide: true,
            });
            const owned = OwnedSynchronousProcess_1.OwnedSynchronousProcess.track(new Promise((resolve) => child.once("close", () => resolve())));
            heartbeatChild = child;
            E2ETrace_1.E2ETrace.asynchronous(trace, child);
            trackGoBuildCacheRetirement(new Promise((resolve, reject) => {
                // Capture this promise while the lexical scope is installed: these
                // events run after the synchronous callback restores its scope.
                child.on("error", (error) => {
                    // A failed spawn can fall back to unavailable. A launched child's
                    // control failure must reach its owner even if it later closes.
                    if (child.pid !== undefined)
                        reject(error);
                });
                child.once("close", () => resolve());
            }));
            if (!owned)
                child.unref();
            if (child.pid === undefined)
                return undefined;
            const deadline = performance.now() + GO_BUILD_CACHE_COORDINATION_HEARTBEAT_MS;
            while (!node_fs_1.default.existsSync(ready)) {
                if (performance.now() >= deadline) {
                    retireGoBuildCacheChild(child);
                    return undefined;
                }
                HeldTerminationSignals_1.HeldTerminationSignals.wait(state, 0, Atomics.load(state, 0), 10);
            }
            return {
                stop: () => {
                    retireGoBuildCacheChild(child);
                },
            };
        }
        catch {
            try {
                if (heartbeatChild !== undefined)
                    retireGoBuildCacheChild(heartbeatChild);
            }
            catch (error) {
                trackGoBuildCacheRetirement(Promise.reject(error));
            }
            return undefined;
        }
        finally {
            try {
                node_fs_1.default.rmSync(ready, { force: true });
            }
            catch { }
        }
    }
    /** Preserve scoped retirement failures without unhandled ordinary rejections. */
    function trackGoBuildCacheRetirement(retirement) {
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.track(retirement);
        void retirement.catch(() => undefined);
    }
    /** Track a real worker termination request, including synchronous refusal. */
    function retireGoBuildCacheWorker(worker) {
        try {
            trackGoBuildCacheRetirement(worker.terminate());
        }
        catch (error) {
            trackGoBuildCacheRetirement(Promise.reject(error));
        }
    }
    /** A kill request never replaces the independently tracked child close. */
    function retireGoBuildCacheChild(child) {
        try {
            child.kill();
        }
        catch (error) {
            trackGoBuildCacheRetirement(Promise.reject(error));
            throw error;
        }
    }
    /**
     * The live records of one coordination directory at `now`. Completed and
     * age-policy-stale records have deletion attempted; inaccessible metadata is
     * retained when its age cannot be established safely. Exact native-guarded
     * build generations are retained independently of status and age. Maintenance
     * records retain their ordinary freshness policy so unrelated guards cannot
     * block independent shared-cache builds indefinitely.
     *
     * @evidence contracts/common.md#principled-implementation Exact native-guarded build generations override status and age; for unguarded records complete status overrides age, and stale ordinary records have removal attempted. Unknown metadata age or far-future clock observations preserve possible work, while unreadable content alone does not prevent age-based expiry.
     * @evidence contracts/common.md#clear-and-simple-design One snapshot feeds a liveness helper and best-effort removal, returning only the protected paths.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts PID lifetime is not substituted for task lifetime; actual task status and heartbeat age drive selection.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes completed/stale reclamation from inaccessible metadata retention.
     * @evidence contracts/portability.md#os-neutral-implementation Native Dirents select ordinary files and sequential lstat/realpath checks validate the coordination directory's observed spelling; no directory handle prevents later replacement.
     * @evidence contracts/performance.md#efficient-algorithms One native-guard snapshot and generation Set membership avoid repeating a guard scan for each lease; one coordination listing and per-selected-record JSON/mtime reads scale with guard and record counts, path strings and metadata bytes, with arrays retaining entry/path text. Future-clock rebasing can add atomic metadata writes, and stale/complete cleanup adds native removals; directory validation adds native resolution without scanning unrelated cache payloads.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Liveness is time-sensitive and filesystem-mutating collection is not memoized.
     *
     * @evidence contracts/performance.md#bound-retention-and-release-resources Unguarded completed and stale records are reclaimed; exact native guards retain build records until qualified closure without age expiry. Unknown metadata or failed deletion can also retain records beyond ordinary grace.
     */
    function collectLiveGoBuildCacheCoordinationRecords(root, directoryName, now) {
        const directory = goBuildCacheCoordinationDirectory(root, directoryName, false);
        if (directory === undefined)
            return [];
        let records;
        try {
            records = node_fs_1.default.readdirSync(directory, { withFileTypes: true });
        }
        catch (error) {
            if (error.code === "ENOENT")
                return [];
            throw error;
        }
        const live = [];
        const protectedGenerations = directoryName === GoBuildCacheCoordination.GO_BUILD_CACHE_LEASE_DIR
            ? SourceNativeRetirement_1.SourceNativeRetirement.protectedGenerations(root)
            : new Set();
        for (const record of records) {
            if (!record.isFile()) {
                continue;
            }
            const file = node_path_1.default.join(directory, record.name);
            const protectedNativeInputs = protectedGenerations === undefined ||
                protectedGenerations.has(record.name);
            if (protectedNativeInputs ||
                goBuildCacheCoordinationRecordIsLive(file, directoryName, now)) {
                live.push(file);
                continue;
            }
            try {
                node_fs_1.default.rmSync(file, { force: true });
            }
            catch { }
        }
        return live;
    }
    GoBuildCacheCoordination.collectLiveGoBuildCacheCoordinationRecords = collectLiveGoBuildCacheCoordinationRecords;
    /**
     * Resolve one private coordination directory without following a project-
     * supplied symlink or junction outside the owned Go cache.
     */
    function goBuildCacheCoordinationDirectory(root, directoryName, create) {
        if (create)
            node_fs_1.default.mkdirSync(root, { recursive: true });
        const directory = node_path_1.default.join(root, directoryName);
        if (create) {
            try {
                node_fs_1.default.mkdirSync(directory);
            }
            catch (error) {
                if (error.code !== "EEXIST")
                    throw error;
            }
        }
        let stats;
        try {
            stats = node_fs_1.default.lstatSync(directory);
        }
        catch (error) {
            if (!create && error.code === "ENOENT") {
                return undefined;
            }
            throw error;
        }
        if (!stats.isDirectory() || stats.isSymbolicLink()) {
            throw new Error(`ttsc: unsafe Go build cache coordination directory: ${directory}`);
        }
        const physicalRoot = node_fs_1.default.realpathSync.native(root);
        const physicalDirectory = node_fs_1.default.realpathSync.native(directory);
        if (node_path_1.default.dirname(physicalDirectory) !== physicalRoot) {
            throw new Error(`ttsc: Go build cache coordination directory escaped its root: ${directory}`);
        }
        return physicalDirectory;
    }
    /** Classify task freshness without deleting under uncertain native state. */
    function goBuildCacheCoordinationRecordIsLive(file, directoryName, now) {
        let contents;
        try {
            contents = node_fs_1.default.readFileSync(file, "utf8");
            const parsed = JSON.parse(contents);
            if (parsed.status === "complete")
                return false;
            // Parse valid records for forward compatibility, but do not equate a PID's
            // lifetime with one task. A failed unlink can leave a record owned by a
            // still-running Vite process, while a dead Node parent can leave its
            // spawnSync Go child alive. The heartbeat/grace below models the task.
            void parsed;
        }
        catch { }
        try {
            const age = now - node_fs_1.default.statSync(file).mtimeMs;
            if (age < -GO_BUILD_CACHE_COORDINATION_CLOCK_SKEW_MS) {
                // A restored cache can carry a far-future timestamp, but the same state
                // also occurs when the system clock moves backward during a real build.
                // Rebase the record and grant one ordinary grace period; an active
                // heartbeat keeps refreshing it, while an orphan then expires normally.
                // Treat a failed rebase as live too: the safe failure mode is to defer
                // opportunistic maintenance, never to delete under a possibly live Go.
                // Replace the directory entry rather than changing its inode in place.
                // A restored or user-modified cache can contain a hard-linked record;
                // utimesSync(file) would then mutate metadata outside the owned cache.
                if (contents !== undefined) {
                    try {
                        SourceBuildCacheLayout_1.SourceBuildCacheLayout.replaceCacheMetadataFile(file, contents);
                    }
                    catch { }
                }
                return true;
            }
            const staleMs = directoryName === GoBuildCacheCoordination.GO_BUILD_CACHE_MAINTENANCE_DIR
                ? GO_BUILD_CACHE_MAINTENANCE_STALE_MS
                : GO_BUILD_CACHE_COORDINATION_STALE_MS;
            return age <= staleMs;
        }
        catch (error) {
            return error.code !== "ENOENT";
        }
    }
})(GoBuildCacheCoordination || (exports.GoBuildCacheCoordination = GoBuildCacheCoordination = {}));
//# sourceMappingURL=GoBuildCacheCoordination.js.map