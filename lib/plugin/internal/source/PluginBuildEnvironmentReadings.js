"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PluginBuildEnvironmentReadings = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_path_1 = __importDefault(require("node:path"));
const node_worker_threads_1 = require("node:worker_threads");
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const workerModuleUrl_1 = require("../../../internal/workerModuleUrl");
const PluginBuildEnvironmentWitness_1 = require("./PluginBuildEnvironmentWitness");
const PluginContentIdentities_1 = require("./PluginContentIdentities");
const pluginBuildEnvironment_1 = require("./pluginBuildEnvironment");
/**
 * Share native build-environment observations between synchronous clients and
 * asynchronous hosts. Variables and pre-read external metadata qualify every
 * reading; an absent or stale cached reading supplies no authority.
 *
 * Cold asynchronous reads run in an exclusively owned worker. Its complete
 * environment snapshot is passed explicitly to the native reader. Publication
 * rechecks both current host variables and external witnesses after transfer.
 * Each request anchors relative paths before it enters the cache or queue. The
 * worker reads the parent's shared environment for native fallback rules;
 * neither it nor this owner writes that environment. Explicit reader inputs
 * still use the request snapshot and publication still qualifies that
 * snapshot.
 *
 * @evidence contracts/common.md#principled-implementation Readings pair complete environment identity with the producer's native pre-read witness. Cached reuse validates that witness, asynchronous publication rechecks variables and witnesses after transfer, and synchronous fresh reads retry once if a comparable observation changed during acquisition.
 * @evidence contracts/common.md#clear-and-simple-design One owner shares observation records across synchronous reads, cache-only proof and asynchronous preparation.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Cold preparation performs the same actual native Go/toolchain reading off-thread; failed or stale observations are never replaced by producer-expected state.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes preparation, publication and cache-only authority; members document their separate execution responsibilities.
 * @evidence contracts/portability.md#os-neutral-implementation Complete environment snapshots use the shared native-name merger; metadata witnesses preserve actual native filesystem and link identity. A supported module URL requires the CommonJS source or emitted worker entry while Node retains inherited execution options and preload hooks.
 * @evidenceExclude contracts/performance.md#efficient-algorithms Individual members own variable indexing, witness validation and native preparation.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The members specify the invalidation and sharing boundaries.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Readings replace existing keys but retain historical directory/environment keys without eviction. One idle worker and its retirement listeners remain process-owned/unreferenced; active work is ref'ed and per-request listeners are removed at settlement. Distinct requests can queue without a population bound/timeout; a stalled request can delay successors. Failed-worker termination is initiated without joining its promise, and this owner does not mutate the shared environment.
 */
var PluginBuildEnvironmentReadings;
(function (PluginBuildEnvironmentReadings) {
    const readings = new Map();
    const pending = new Map();
    let worker;
    let queue = Promise.resolve();
    /**
     * Return a qualified reading without starting a native subprocess or cold
     * content/environment preparation. Witness validation still queries native
     * filesystem/link/ambient-variable state. Undefined requires preparation or
     * invalidation, rather than a cold fallback.
     *
     * @evidence contracts/common.md#principled-implementation Both current full variables and every external-path witness must match before cached authority is returned.
     * @evidence contracts/common.md#clear-and-simple-design One optional digest boundary distinguishes usable proof from unavailable proof.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A stale or absent reading returns undefined instead of trusting a pathname, source watcher or reported expected digest.
     * @evidence contracts/common.md#meaningful-documentation The prose explicitly excludes native subprocess and cold-content preparation.
     * @evidence contracts/portability.md#os-neutral-implementation Native metadata and canonical environment names determine equality without OS-wide casing guesses.
     * @evidence contracts/performance.md#efficient-algorithms Variable merging/sorting/hashing processes full name/value bytes and directory text. Witness validation queries native path metadata/link spelling and ambient variables, with their path/lookup/text costs; no Go process or SDK content hashing is started here, but V/P counts alone do not bound native work.
     * @evidence contracts/performance.md#reuse-equivalent-work Only a still-qualified directory/environment reading is shared.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The operation borrows a process-owned record and retains no request history.
     */
    function cached(directory) {
        const known = readings.get(key(anchorDirectory(directory), process.env));
        return known !== undefined &&
            PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.reusable(known.witness)
            ? known.environment
            : undefined;
    }
    PluginBuildEnvironmentReadings.cached = cached;
    /**
     * Qualify a batch in one synchronous observation transaction. Shared SDK
     * paths and the complete variable identity are read once, even when several
     * plugin directories use them. Missing readings remain explicitly missing.
     *
     * WARNING (#1712): this map belongs only to the following synchronous proof.
     * Never retain it across an await, delivery, build boundary or publication. A
     * process-permanent positive witness would miss changed Go tools and GOENV
     * files (#1516); independently checking it in every helper instead multiplies
     * a thousands-file GOROOT scan by modules and proof layers.
     *
     * @evidence contracts/common.md#principled-implementation One current variable snapshot and native path observation are compared against each reading's own expected witness; conflicting expected states cannot both pass.
     * @evidence contracts/common.md#clear-and-simple-design One batch operation owns shared validation without changing synchronous reads or native worker publication boundaries.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Undefined is retained for absent or stale authority; no positive verdict survives this explicit observation transaction.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs state scope, missing semantics and the performance/correctness regressions prevented by the lifetime restriction.
     * @evidence contracts/portability.md#os-neutral-implementation Existing native witness keys preserve filesystem, link and ambient-variable distinctions; no platform case assumption is added.
     * @evidence contracts/performance.md#efficient-algorithms Full variables are indexed once; each distinct witnessed path is queried once while each reading compares its own witness entries. Work is proportional to variable bytes, total witness entries and unique native dependencies rather than repeated native SDK scans.
     * @evidence contracts/performance.md#reuse-equivalent-work Only current native observations within this synchronous batch are shared; the returned digests do not authorize reuse after another asynchronous boundary.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The native observation map is call-local and the digest map transfers to its immediate proof caller; no handle or historical registry is acquired.
     */
    function cachedAll(directories) {
        let variables;
        const current = new Map();
        const result = new Map();
        for (const directory of directories) {
            if (result.has(directory))
                continue;
            const known = readings.get(anchorDirectory(directory) + (variables ??= key("", process.env)));
            result.set(directory, known !== undefined &&
                PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.reusable(known.witness, current)
                ? known.environment
                : undefined);
        }
        return result;
    }
    PluginBuildEnvironmentReadings.cachedAll = cachedAll;
    /**
     * Read synchronously for clients whose API owns synchronous native work.
     * Explicit refresh preserves the original fresh-comparison semantics.
     *
     * WARNING (#1725): the map above ends with the process, and every consumer
     * that proves a plugin-source state starts a new one: a bundler worker, a
     * capability host, the language server. Without the project's record store
     * each of them walked and hashed the whole GOROOT (1.7 s for the bundled
     * toolchain) on its first proof. A caller that names its project lets a miss
     * prove the SDK and executables from the plugin cache's records.
     *
     * @param directory Plugin source directory whose build environment is read.
     * @param refresh Bypass a cached reading.
     * @param projectRoot Project whose plugin cache root holds the records.
     * @evidence contracts/common.md#principled-implementation The same native reader constructs a digest and pre-read witness. The synchronous owner retries a moved observation once with a fresh witness, refuses repeated drift and leaves unproved readings ineligible for reuse.
     * @evidence contracts/common.md#clear-and-simple-design The synchronous boundary shares cached authority and delegates fresh observation to its owning reader.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A requested refresh actually probes the selected native toolchain.
     * @evidence contracts/common.md#meaningful-documentation Native prose identifies the synchronous execution owner and explicit refresh meaning.
     * @evidence contracts/portability.md#os-neutral-implementation Native Go selection and filesystem witnesses remain delegated to the shared reader.
     * @evidence contracts/performance.md#efficient-algorithms Hits pay complete variable-text indexing and native witness queries. A miss or refresh merges the environment once and performs at most two native reads and metadata comparisons. Native pathname and environment text, SDK content and subprocess costs depend on the selected inputs.
     * @evidence contracts/performance.md#reuse-equivalent-work Synchronous and asynchronous clients share the same qualified readings; a miss of a caller naming its project takes SDK and executable digests from the record store across processes.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Retention belongs to the namespace; this call publishes one replacement record.
     */
    function read(directory, refresh = false, projectRoot) {
        directory = anchorDirectory(directory);
        const known = refresh ? undefined : cached(directory);
        if (known !== undefined)
            return known;
        const env = SidecarEnvironment_1.SidecarEnvironment.merge(process.env);
        if (projectRoot !== undefined)
            projectRoot = anchorDirectory(projectRoot);
        const identities = projectRoot === undefined
            ? undefined
            : PluginContentIdentities_1.PluginContentIdentities.open({
                projectRoot,
                env,
                sources: [directory],
            });
        for (let attempt = 0; attempt < 2; attempt += 1) {
            const witness = new Map();
            const environment = (0, pluginBuildEnvironment_1.pluginBuildEnvironment)(directory, env, witness, identities, undefined, projectRoot);
            if (PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.hasChanged(witness))
                continue;
            readings.set(key(directory, env), { environment, witness });
            return environment;
        }
        throw new Error(`ttsc: the Go build environment changed while reading ${directory}`);
    }
    PluginBuildEnvironmentReadings.read = read;
    /**
     * Prepare native authority off the host thread, sharing equivalent concurrent
     * requests. A changed environment or witness during transfer refuses the
     * reading; the caller's admission/recovery policy owns a fresh attempt.
     * Worker errors/exits retire and reject; a native-reader error returned in a
     * normal message rejects the request while retaining that live worker. Later
     * requests can create a worker after retirement. Refresh bypasses a cached
     * reading but can still share an equivalent in-flight request.
     *
     * A caller that names its project lets the worker prove the SDK and
     * executables from the plugin cache's records (#1722). The worker is its own
     * isolate, so without them it reads the whole GOROOT once per process, which
     * a bundler or runtime restarting on every edit pays every time.
     *
     * @param directory Plugin source directory whose build environment is read.
     * @param refresh Bypass a cached reading.
     * @param projectRoot Project whose plugin cache root holds the records.
     * @evidence contracts/common.md#principled-implementation Worker results publish only under their exact current variable identity and still-current native pre-read witness; changed or unwitnessable transfer windows reject instead of publishing authority or retrying indefinitely.
     * @evidence contracts/common.md#clear-and-simple-design Qualified hits return immediately; equivalent misses share one pending promise and exclusive queued worker request.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Go/environment/SDK preparation occurs in the worker rather than blocking the async host or fabricating a digest from compiler output.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains equivalent sharing, freshness refusal and failed-worker recovery.
     * @evidence contracts/portability.md#os-neutral-implementation Explicit complete environment snapshots and native worker paths preserve host identity and avoid shell commands.
     * @evidence contracts/performance.md#efficient-algorithms Qualified hits inspect full variable text and native witnesses. Misses key/transfer environment data, serialize native preparation on one warm worker, and reindex variables/validate witness after reply; environment/witness/file/path bytes and queueing contribute cost. Equivalent pending requests share one producer attempt, not an independent native preparation each.
     * @evidence contracts/performance.md#reuse-equivalent-work Pending identity is directory plus complete variables; the warm worker shares native toolchain memos while published authority still requires fresh witness validation.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Pending identity entries are removed in finally at settlement and per-request worker listeners are removed by the terminal path. Idle worker remains unreferenced with lifetime retirement listeners; worker failure initiates termination without awaiting completion. Distinct queued contexts retain environment/witness/promise data without a population bound or timeout, and a stalled producer blocks later queued work.
     */
    async function prepare(directory, refresh = false, projectRoot) {
        directory = anchorDirectory(directory);
        const known = refresh ? undefined : cached(directory);
        if (known !== undefined)
            return known;
        const env = SidecarEnvironment_1.SidecarEnvironment.merge(process.env);
        const identity = key(directory, env);
        const existing = pending.get(identity);
        if (existing !== undefined)
            return existing;
        if (projectRoot !== undefined)
            projectRoot = anchorDirectory(projectRoot);
        const request = (async () => {
            const reading = await observe(directory, env, projectRoot);
            if (identity !== key(directory, process.env) ||
                !PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.holds(reading.witness))
                throw new Error(`ttsc: plugin build environment could not be qualified for ${directory}`);
            readings.set(identity, reading);
            return reading.environment;
        })();
        pending.set(identity, request);
        try {
            return await request;
        }
        finally {
            if (pending.get(identity) === request)
                pending.delete(identity);
        }
    }
    PluginBuildEnvironmentReadings.prepare = prepare;
    /**
     * Anchor before queuing while preserving native POSIX traversal through
     * links.
     */
    function anchorDirectory(directory) {
        if (process.platform === "win32") {
            const root = node_path_1.default.parse(directory).root;
            // Win32 resolution supplies the drive for rooted and drive-relative names.
            return node_path_1.default.isAbsolute(directory) && root.length > 1
                ? directory
                : node_path_1.default.resolve(directory);
        }
        return node_path_1.default.isAbsolute(directory)
            ? directory
            : `${process.cwd()}${node_path_1.default.sep}${directory}`;
    }
    function key(directory, env) {
        const variables = node_crypto_1.default.createHash("sha256");
        for (const [name, value] of Object.entries(SidecarEnvironment_1.SidecarEnvironment.merge(env)).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)))
            if (value !== undefined)
                variables.update(`${name.length}:${name}${value.length}:${value}\0`);
        return `${directory}\0${variables.digest("hex")}`;
    }
    function observe(directory, env, projectRoot) {
        const request = queue.then(() => new Promise((resolve, reject) => {
            const current = acquireWorker();
            current.ref();
            let settled = false;
            const release = (reusable) => {
                if (settled)
                    return false;
                settled = true;
                current.off("message", onMessage);
                current.off("error", onError);
                current.off("exit", onExit);
                if (reusable)
                    current.unref();
                else {
                    if (worker === current)
                        worker = undefined;
                    void current.terminate();
                }
                return true;
            };
            const onMessage = (reply) => {
                if (!release(true))
                    return;
                if ("thrown" in reply)
                    reject(reply.thrown);
                else
                    resolve(reply);
            };
            const onError = (error) => {
                if (release(false))
                    reject(error);
            };
            const onExit = (code) => {
                if (release(false))
                    reject(new Error(`ttsc: build environment worker exited with code ${code} before answering`));
            };
            current.on("message", onMessage);
            current.on("error", onError);
            current.on("exit", onExit);
            try {
                current.postMessage({ directory, env, projectRoot });
            }
            catch (error) {
                release(false);
                reject(error);
            }
        }));
        queue = request.then(() => undefined, () => undefined);
        return request;
    }
    function acquireWorker() {
        if (worker !== undefined)
            return worker;
        const created = new node_worker_threads_1.Worker((0, workerModuleUrl_1.workerModuleUrl)(node_path_1.default.join(__dirname, `pluginBuildEnvironmentWorker${node_path_1.default.extname(__filename)}`)), {});
        worker = created;
        const retire = () => {
            if (worker === created)
                worker = undefined;
        };
        // Idle death must retire the cached thread without an unhandled error;
        // active requests additionally own their terminal rejection listeners.
        created.on("error", retire);
        created.on("exit", retire);
        return created;
    }
})(PluginBuildEnvironmentReadings || (exports.PluginBuildEnvironmentReadings = PluginBuildEnvironmentReadings = {}));
//# sourceMappingURL=PluginBuildEnvironmentReadings.js.map