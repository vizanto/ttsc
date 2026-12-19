"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResidentCheckProcessPool = void 0;
const node_path_1 = __importDefault(require("node:path"));
const runtimeExecutableIdentity_1 = require("../../internal/runtimeExecutableIdentity");
const ResidentCheckProcess_1 = require("./ResidentCheckProcess");
/**
 * Resident `check-serve` processes one watch shares among its projects.
 *
 * A host that declares `residentCheckProjects` serves several projects from one
 * process: each request names its project by the `check` argv after the
 * subcommand, and the projects' Programs share the files they parse. A watch
 * reaches one project per delegated workspace config, and one process per
 * project held each shared source once per project (samchon/ttsc#2087). The
 * pool keys a process by executable identity, plugin name and complete
 * environment, because a host reads its environment for the whole process;
 * projects whose environments differ get their own processes.
 *
 * {@link acquire} hands each project a lease. Releasing the last lease, or any
 * lease of a failed process, retires the process; releasing another lease drops
 * that project's state in the process. A later acquisition after a retirement
 * starts a fresh process.
 *
 * @evidence contracts/common.md#principled-implementation A host answers each project's request as a process started for that project would: the argv travels with the request, the environment is part of the key, and the host enters the project's working directory. Retirement follows the last user or a transport failure, which fails every lease of the process at once.
 * @evidence contracts/common.md#clear-and-simple-design The pool owns process identity and lease counting; each session keeps owning its requests, buffers and fallback through the same client shape a dedicated process has.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A second lease for a project the process already serves is refused, so two change streams never drive one project state; the caller then starts a dedicated process.
 * @evidence contracts/common.md#meaningful-documentation Native prose states sharing, keying, lease release and retirement.
 * @evidence contracts/portability.md#os-neutral-implementation Spawning, pipes and termination stay in ResidentCheckProcess; the pool compares environment entries by their native names and values.
 * @evidence contracts/performance.md#efficient-algorithms Acquisition is one map lookup and one set insertion after the caller's key; release is one set deletion and one request or retirement.
 * @evidence contracts/performance.md#reuse-equivalent-work Projects that share an executable and environment share one process and its parse cache; a project's own state stays separate.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The pool holds one entry per live process and one argv key per leased project; the last release or a failure removes the entry, and close retires every process still held.
 */
class ResidentCheckProcessPool {
    spawn;
    entries = new Map();
    /**
     * Create an empty pool.
     *
     * @param spawn Start one process; the default starts a real
     *   {@link ResidentCheckProcess}.
     */
    constructor(spawn = (options) => new ResidentCheckProcess_1.ResidentCheckProcess(options)) {
        this.spawn = spawn;
    }
    /**
     * Lease the process of `key` for `project`, starting it with `options` when
     * none runs. Returns undefined when that process already serves `project`.
     *
     * @param key Identity from {@link ResidentCheckProcessPool.key}, or undefined
     *   if the executable could not be identified for sharing.
     * @param options How to start the process; only the first lessee's are used.
     * @param project The `check` argv after its subcommand.
     * @evidence contracts/common.md#principled-implementation A process is shared only under its full key, and one project holds at most one lease on it.
     * @evidence contracts/common.md#clear-and-simple-design One lookup selects or starts the process and one lease object carries the project.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A duplicate project is refused rather than merged into another session's change stream.
     * @evidence contracts/common.md#meaningful-documentation Prose states the start, reuse and refusal cases.
     * @evidence contracts/portability.md#os-neutral-implementation The project name is the JSON of its argv; spawning stays in the injected starter.
     * @evidence contracts/performance.md#efficient-algorithms One map lookup, one set lookup and insertion, and one argv serialization.
     * @evidence contracts/performance.md#reuse-equivalent-work A later project with the same key reuses the running process.
     * @evidence contracts/performance.md#bound-retention-and-release-resources An entry exists only while a lease holds it; the lease's release removes the project and the last one removes the entry.
     */
    acquire(key, options, project) {
        if (key === undefined)
            return undefined;
        const name = JSON.stringify(project);
        let entry = this.entries.get(key);
        if (entry?.projects.has(name) === true)
            return undefined;
        if (entry === undefined) {
            entry = { process: this.spawn(options), projects: new Set() };
            this.entries.set(key, entry);
        }
        entry.projects.add(name);
        return new Lease(this.entries, key, entry, name, [...project]);
    }
    /**
     * Retire every process still held and await their close.
     *
     * @evidence contracts/common.md#principled-implementation Every held process closes, and each failure is reported after all have settled.
     * @evidence contracts/common.md#clear-and-simple-design The pool clears its entries before closing, so no lease can reach a closing process through it.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed close is reported, not swallowed.
     * @evidence contracts/common.md#meaningful-documentation The summary states the retirement and the join.
     * @evidence contracts/portability.md#os-neutral-implementation Termination stays in each process client.
     * @evidence contracts/performance.md#efficient-algorithms One pass over the live entries.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Shutdown computes nothing to share.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Every process still held is closed and the map is emptied.
     */
    async close() {
        const entries = [...this.entries.values()];
        this.entries.clear();
        const results = await Promise.allSettled(entries.map((entry) => entry.process.close()));
        const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
        if (errors.length !== 0)
            throw new AggregateError(errors, "ttsc: resident check pool shutdown failed");
    }
}
exports.ResidentCheckProcessPool = ResidentCheckProcessPool;
(function (ResidentCheckProcessPool) {
    /**
     * Identify a shareable process from its executable, plugin name and
     * environment. Windows can change an executable's ctime on launch. The shared
     * executable identity uses ctime to validate bytes but leaves it out of the
     * key, so a new project can join the process that just started. If the
     * executable cannot be identified, use the dedicated spawn path.
     *
     * @param binary The host executable.
     * @param name The plugin name, when it has one.
     * @param env The complete environment the process starts with.
     * @param identities The invocation's executable digest store, if available.
     * @evidence contracts/common.md#principled-implementation The key holds every input the host reads for the whole process, so projects share a process only when a process of their own would see the same values.
     * @evidence contracts/common.md#clear-and-simple-design One JSON tuple of executable path and the shared executable fingerprint, plugin name and sorted environment entries.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No variable is dropped from the key by name.
     * @evidence contracts/common.md#meaningful-documentation The summary names each part of the identity.
     * @evidence contracts/portability.md#os-neutral-implementation The shared executable fingerprint preserves native file identity. Environment names retain their supplied spelling.
     * @evidence contracts/performance.md#efficient-algorithms A proven fingerprint needs only executable and record metadata reads and a small record read. Otherwise the shared owner hashes one stream. The other work is one environment sort and one serialization.
     * @evidence contracts/performance.md#reuse-equivalent-work The caller supplies its already open digest store. A current record supplies unchanged bytes and a changed timestamp requires new proof without itself splitting the pool.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The function retains nothing.
     */
    function key(binary, name, env, identities) {
        const executable = node_path_1.default.resolve(binary);
        const identity = (0, runtimeExecutableIdentity_1.runtimeExecutableIdentity)(executable, identities);
        if (identity === undefined)
            return undefined;
        const entries = Object.entries(env)
            .filter((entry) => entry[1] !== undefined)
            .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
        return JSON.stringify([executable, identity, name, entries]);
    }
    ResidentCheckProcessPool.key = key;
})(ResidentCheckProcessPool || (exports.ResidentCheckProcessPool = ResidentCheckProcessPool = {}));
/** One project's use of a pooled process. */
class Lease {
    entries;
    key;
    entry;
    name;
    project;
    released;
    retiring = false;
    constructor(entries, key, entry, name, project) {
        this.entries = entries;
        this.key = key;
        this.entry = entry;
        this.name = name;
        this.project = project;
    }
    request(payload) {
        if (this.released !== undefined)
            return Promise.reject(new Error("ttsc: resident check lease released"));
        return this.entry.process
            .request({ ...payload, project: this.project })
            .catch((error) => {
            this.fail();
            throw error;
        });
    }
    dispose() {
        if (this.released !== undefined)
            return;
        this.entry.projects.delete(this.name);
        if (this.entry.failed === true || this.entry.projects.size === 0) {
            this.released = this.retire();
            return;
        }
        this.released = this.entry.process
            .request({ project: this.project, release: true })
            .then(() => { }, () => {
            this.fail();
            return this.entry.process.waitForExit();
        });
    }
    waitForExit() {
        return this.released ?? this.entry.process.waitForExit();
    }
    async close() {
        this.dispose();
        await this.released;
        if (this.retiring)
            await this.entry.process.close();
    }
    /** Mark the process failed, so every lease retires instead of releasing. */
    fail() {
        this.entry.failed = true;
        if (this.entries.get(this.key) === this.entry)
            this.entries.delete(this.key);
        this.entry.process.dispose();
    }
    retire() {
        this.retiring = true;
        if (this.entries.get(this.key) === this.entry)
            this.entries.delete(this.key);
        this.entry.process.dispose();
        return this.entry.process.waitForExit();
    }
}
//# sourceMappingURL=ResidentCheckProcessPool.js.map