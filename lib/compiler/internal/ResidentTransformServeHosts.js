"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResidentTransformServeHosts = void 0;
const node_os_1 = require("node:os");
const node_path_1 = __importDefault(require("node:path"));
const runtimeExecutableIdentity_1 = require("../../internal/runtimeExecutableIdentity");
const ResidentTransformServeHost_1 = require("./ResidentTransformServeHost");
const BATCH_ENV_1 = require("./sharedHost/BATCH_ENV");
const SidecarEnvironment_1 = require("./sharedHost/SidecarEnvironment");
/**
 * The resident `transform-serve` hosts of this process, keyed by the invocation
 * each one can stand in for.
 *
 * A transform generation runs a plugin host's `transform` command once. When
 * the host binary, its working directory and every environment variable except
 * the per-invocation ones match an earlier generation, a resident host answers
 * instead, as `tsc --watch` keeps one compiler across changes: the generation's
 * own arguments and per-invocation variables (the temporary directories and the
 * compilation snapshot) travel with its request. Generated utility hosts also
 * receive the linked manifest in argv and semantic config with each request.
 * The binary's identity includes its target and bytes. A rewrite can keep both
 * the file size and the modification time.
 *
 * {@link run} resolves `undefined` instead of an answer when the host for the
 * key is answering another generation, or dies; the caller then runs the
 * one-shot command, so concurrent generations keep their parallelism and a
 * crash costs one cold run. Each host retains at most one Program. At most
 * {@link MAX_HOSTS} hosts are alive, busy ones included: a key without a host
 * retires the least recently used idle host to make room, and when every host
 * is busy it starts none and runs one-shot. A host idle for {@link IDLE_MS}
 * retires; hosts never keep the process alive and end with it.
 *
 * @evidence contracts/common.md#principled-implementation The key holds every input that can change a host's answer other than the request-scoped arguments and variables, so a host only answers for invocations it reproduces; busy or dead hosts give way to the one-shot command.
 * @evidence contracts/common.md#clear-and-simple-design One registry owns keying, selection and retirement; the host client owns its process and protocol.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No answer is cached; each generation runs in a host. Batch tuning, which belongs to a process that ends with its batch, is withheld from resident hosts rather than started in them.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the key, the request-scoped variables, fallback, bounds and lifetime.
 * @evidence contracts/portability.md#os-neutral-implementation SidecarEnvironment handles native names and Windows spawn inheritance. The executable identity includes physical path and file metadata.
 * @evidence contracts/performance.md#efficient-algorithms One executable fingerprint, one environment sort and one registry lookup serve a call. The worker uses the plugin load's digest store.
 * @evidence contracts/performance.md#reuse-equivalent-work A matching invocation reuses the host process and, through it, the previous generation's parsed files and per-file diagnostics.
 * @evidence contracts/performance.md#bound-retention-and-release-resources At most MAX_HOSTS hosts live, busy ones included, because a host starts only after admission makes room for it; each idle one lives at most IDLE_MS behind an unreferenced timer, and none keeps the process alive.
 */
var ResidentTransformServeHosts;
(function (ResidentTransformServeHosts) {
    /** Variables each invocation allocates for itself, sent with its request. */
    ResidentTransformServeHosts.REQUEST_SCOPED = [
        "TEMP",
        "TMP",
        "TMPDIR",
        "TTSC_COMPILATION_SNAPSHOT",
    ];
    const LINKED_REQUEST_SCOPED = [
        ...ResidentTransformServeHosts.REQUEST_SCOPED,
        "TTSC_SEMANTIC_CONFIG_PATH",
    ];
    /** Most hosts alive at once, the bound the transform worker pool keeps. */
    ResidentTransformServeHosts.MAX_HOSTS = (0, node_os_1.availableParallelism)();
    /** How long an idle host waits for its next generation. */
    ResidentTransformServeHosts.IDLE_MS = 5 * 60 * 1000;
    /**
     * Split one command into the reusable process identity and the request's
     * environment. Generated utility hosts install their manifest from argv.
     *
     * @evidence contracts/common.md#principled-implementation Every process input except the explicit request fields participates in the invocation key.
     * @evidence contracts/common.md#clear-and-simple-design The same preparation returns the key and both environment layers to the dispatcher.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Only generated utility commands omit the duplicated manifest. An unidentifiable executable falls back to one-shot dispatch.
     * @evidence contracts/common.md#meaningful-documentation The comment describes what crosses the request boundary.
     * @evidence contracts/portability.md#os-neutral-implementation The native environment helper handles Windows aliases and the spawn-inherited Windows variables.
     * @evidence contracts/performance.md#efficient-algorithms Only direct calls without a worker fingerprint stream the executable here. Environment sorting costs O(n log n) comparisons.
     * @evidence contracts/performance.md#reuse-equivalent-work Request-local fields can vary without forcing another equivalent compiler process.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The caller owns the returned strings and copied environment. No process starts during preparation.
     */
    function prepare(call) {
        const identity = call.binaryIdentity ?? (0, runtimeExecutableIdentity_1.runtimeExecutableIdentity)(call.binary);
        if (identity === undefined)
            return undefined;
        const env = { ...call.env };
        if (process.platform === "win32")
            // The one-shot spawn would receive these from this process when its
            // environment omits them; name them so the host and each request see
            // the same values. This thread's environment is the process's own.
            for (const name of WINDOWS_SPAWN_INHERITED)
                if (SidecarEnvironment_1.SidecarEnvironment.read(env, name) === undefined)
                    SidecarEnvironment_1.SidecarEnvironment.write(env, name, process.env[name]);
        const environment = {};
        if (call.linkedProjects)
            SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_LINKED_PLUGINS_JSON", undefined);
        for (const name of call.linkedProjects
            ? LINKED_REQUEST_SCOPED
            : ResidentTransformServeHosts.REQUEST_SCOPED) {
            environment[name] = SidecarEnvironment_1.SidecarEnvironment.read(env, name) ?? null;
            SidecarEnvironment_1.SidecarEnvironment.write(env, name, undefined);
        }
        SidecarEnvironment_1.SidecarEnvironment.write(env, BATCH_ENV_1.BATCH_ENV, undefined);
        try {
            return {
                key: invocationKey(call.binary, identity, call.cwd, env),
                env,
                environment,
            };
        }
        catch {
            return undefined;
        }
    }
    ResidentTransformServeHosts.prepare = prepare;
    /**
     * Answer one generation from a resident host, or resolve `undefined` for the
     * caller to run the one-shot command.
     *
     * @evidence contracts/common.md#principled-implementation A host is selected only by the invocation key; a busy, dead or unstartable host yields to the one-shot command.
     * @evidence contracts/common.md#clear-and-simple-design Selection, the run and retirement scheduling follow in one function.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A failure to start or to answer never fabricates an answer.
     * @evidence contracts/common.md#meaningful-documentation The namespace paragraphs state the policy this function applies.
     * @evidence contracts/portability.md#os-neutral-implementation The environment split uses native name identity.
     * @evidence contracts/performance.md#efficient-algorithms Preparation supplies one key for one map lookup. Admission visits at most MAX_HOSTS entries before a host starts.
     * @evidence contracts/performance.md#reuse-equivalent-work A matching idle host answers the generation.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Admission before a start and idle timers keep the population within MAX_HOSTS and IDLE_MS; no host starts only to be retired.
     */
    async function run(call) {
        const prepared = prepare(call);
        if (!prepared)
            return undefined;
        const { key, env, environment } = prepared;
        let entry = HOSTS.get(key);
        if (entry !== undefined && !entry.host.alive) {
            retire(key, entry);
            entry = undefined;
        }
        if (entry?.host.busy)
            return undefined;
        if (entry === undefined) {
            if (!admit())
                return undefined;
            let host;
            try {
                host = new ResidentTransformServeHost_1.ResidentTransformServeHost({
                    binary: call.binary,
                    cwd: call.cwd,
                    env,
                });
            }
            catch {
                return undefined;
            }
            entry = { host, idle: undefined };
        }
        // Map order is recency: the most recently used host is last.
        HOSTS.delete(key);
        HOSTS.set(key, entry);
        if (entry.idle !== undefined)
            clearTimeout(entry.idle);
        entry.idle = undefined;
        const answer = await entry.host.run(call.args, environment);
        if (!entry.host.alive) {
            retire(key, entry);
            return undefined;
        }
        if (HOSTS.get(key) === entry) {
            const settled = entry;
            settled.idle = setTimeout(() => retire(key, settled), ResidentTransformServeHosts.IDLE_MS);
            settled.idle.unref();
        }
        return answer;
    }
    ResidentTransformServeHosts.run = run;
    /**
     * Retire every host. A pending generation resolves `undefined` and runs
     * one-shot.
     *
     * @evidence contracts/common.md#principled-implementation Disposal goes through each host's own shutdown.
     * @evidence contracts/common.md#clear-and-simple-design One loop over the registry.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A pending generation falls back rather than failing.
     * @evidence contracts/common.md#meaningful-documentation The summary states the effect on pending generations.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Process termination belongs to the host client.
     * @evidence contracts/performance.md#efficient-algorithms One pass over at most MAX_HOSTS entries.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Disposal shares no work.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Every host and idle timer is released.
     */
    function dispose() {
        for (const [key, entry] of [...HOSTS])
            retire(key, entry);
    }
    ResidentTransformServeHosts.dispose = dispose;
    /**
     * Make room for one more host by retiring least recently used idle hosts.
     * Returns whether there is room; when every live host is busy there is none,
     * and no host is started.
     */
    function admit() {
        for (const [key, entry] of HOSTS) {
            if (HOSTS.size < ResidentTransformServeHosts.MAX_HOSTS)
                break;
            if (!entry.host.busy)
                retire(key, entry);
        }
        return HOSTS.size < ResidentTransformServeHosts.MAX_HOSTS;
    }
    function retire(key, entry) {
        if (entry.idle !== undefined)
            clearTimeout(entry.idle);
        entry.idle = undefined;
        if (HOSTS.get(key) === entry)
            HOSTS.delete(key);
        entry.host.dispose();
    }
    /** The invocation key: binary identity, working directory and environment. */
    function invocationKey(binary, identity, cwd, env) {
        return JSON.stringify([
            node_path_1.default.resolve(binary),
            identity,
            node_path_1.default.resolve(cwd),
            Object.entries(env)
                .filter((entry) => entry[1] !== undefined)
                .map(([name, value]) => [
                process.platform === "win32" ? name.toUpperCase() : name,
                value,
            ])
                .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
        ]);
    }
    /**
     * Variables libuv's Windows process spawn copies from the spawning process
     * when the supplied environment omits them (`required_vars` in
     * `src/win/process.c`).
     */
    const WINDOWS_SPAWN_INHERITED = [
        "HOMEDRIVE",
        "HOMEPATH",
        "LOGONSERVER",
        "PATH",
        "SYSTEMDRIVE",
        "SYSTEMROOT",
        "TEMP",
        "USERDOMAIN",
        "USERNAME",
        "USERPROFILE",
        "WINDIR",
    ];
    const HOSTS = new Map();
})(ResidentTransformServeHosts || (exports.ResidentTransformServeHosts = ResidentTransformServeHosts = {}));
//# sourceMappingURL=ResidentTransformServeHosts.js.map