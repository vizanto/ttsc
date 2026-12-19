"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RuntimeDependencyPrebuild = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const E2ETrace_1 = require("../../../internal/E2ETrace");
const ProcessTree_1 = require("./ProcessTree");
const workspaceReferenceDependencies_1 = require("./workspaceReferenceDependencies");
const writeRuntimeManifest_1 = require("./writeRuntimeManifest");
/**
 * Build the dependency projects a program used last time while its entry
 * project builds, instead of one after another at their first import.
 *
 * A program that imports workspace packages exporting TypeScript reaches each
 * package's own project only once it runs, so a run that rebuilt them compiled
 * them serially, each blocking the module that imported it, and none before the
 * entry project finished (samchon/ttsc#1859). Which projects a program reaches
 * is known after its first run: every process of the run notes each dependency
 * project it served in the run directory, and the launcher keeps that list in
 * the runtime build store, keyed by the entry project and its plugin policy.
 * The next run starts parallel worker processes (four on up to four-core hosts,
 * scaling up to eight on wider hosts) for the listed projects as soon as its
 * run directory exists; when no prior list exists yet, the first run seeds from
 * transitive workspace `references` whose packages expose TypeScript under the
 * active Node export conditions (samchon/ttsc#2122). Each worker builds or
 * adopts its projects through the same per-run dependency cache, lock and store
 * as the program, which then finds each ready or waits for the worker holding
 * its lock. Starting them only after the entry build was measured to double the
 * cost of a run whose edit reached both the entry and a dependency. A worker's
 * cache decisions are speculative, so it reports them apart from the program's
 * own (`RuntimeBuildExplanation.speculative`), and a run whose entry build
 * fails stops its workers.
 *
 * No worker starts when `NODE_OPTIONS` selects an inspector, since a worker
 * runs under the program's options and would open, or wait for, a debugger of
 * its own.
 *
 * The list is a hint, not an input: a project the program no longer reaches
 * costs a build it did not need, and one it newly reaches is built at its first
 * import as before and listed for the next run. Workers still running when the
 * program ends are stopped together with the compiler each runs
 * (`ProcessTree`), since their only remaining value is a build a later run can
 * make itself; the run directory they write into goes next.
 *
 * @evidence contracts/common.md#principled-implementation Workers run the program's own dependency build under the program's environment and the run's manifest, so the per-run cache key, lock and store entry are the ones the program asks for.
 * @evidence contracts/common.md#clear-and-simple-design One namespace owns the list file, its record in the store and the worker lifecycle; the build itself stays with the runtime hooks.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed or stopped worker changes nothing the program relies on: the program builds what it needs itself.
 * @evidence contracts/common.md#meaningful-documentation Native prose states where the list comes from, how workers meet the program and why stale entries are harmless.
 * @evidence contracts/portability.md#os-neutral-implementation Workers are the current Node executable with argument arrays and no shell, started and stopped as process trees through ProcessTree; paths are native.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace groups operations; each states its cost.
 * @evidence contracts/performance.md#reuse-equivalent-work A worker's build is the program's own build of that project in this run, shared through the run's dependency cache.
 * @evidence contracts/performance.md#bound-retention-and-release-resources At most eight workers run (four on hosts with up to four cores); the launcher stops and joins them before the run directory goes, and in-process `ttsc/register` hosts unref and synchronously stop them on exit.
 */
var RuntimeDependencyPrebuild;
(function (RuntimeDependencyPrebuild) {
    /** File in a run directory listing the dependency projects it served. */
    RuntimeDependencyPrebuild.USED_FILENAME = "dependency-projects.txt";
    /**
     * Note that this run served `tsconfig`'s project. Called by every process of
     * a run once per project.
     *
     * @param runDir The run directory.
     * @param tsconfig The served project's config.
     * @param canChange Current directory qualification for a system run.
     * @evidence contracts/common.md#principled-implementation One appended line per noted project; duplicates from several processes are removed when the list is kept.
     * @evidence contracts/common.md#clear-and-simple-design One append.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed append only loses a hint.
     * @evidence contracts/common.md#meaningful-documentation The prose states who calls it.
     * @evidence contracts/portability.md#os-neutral-implementation Native append of a native path and a line feed.
     * @evidence contracts/performance.md#efficient-algorithms One small append.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Noting is an effect.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The file lives in the run directory and goes with it.
     */
    function note(runDir, tsconfig, canChange) {
        try {
            const file = node_path_1.default.join(runDir, RuntimeDependencyPrebuild.USED_FILENAME);
            if (canChange === undefined)
                node_fs_1.default.appendFileSync(file, tsconfig + "\n");
            else if (canChange(runDir)) {
                const descriptor = openHint(file, true);
                try {
                    node_fs_1.default.appendFileSync(descriptor, tsconfig + "\n");
                }
                finally {
                    node_fs_1.default.closeSync(descriptor);
                }
            }
        }
        catch {
            /* The next run builds this project at its first import. */
        }
    }
    RuntimeDependencyPrebuild.note = note;
    /**
     * Keep the projects this run served for the next run of the same entry.
     * Called by the launcher before the run directory goes.
     *
     * @param props.runDir The run directory.
     * @param props.store The runtime build store.
     * @param props.tsconfig The entry project's config.
     * @param props.plugins The run's plugin policy.
     * @param props.canChange Current directory qualification for system storage.
     * @evidence contracts/common.md#principled-implementation The record holds the sorted distinct projects of this run, replacing the previous run's.
     * @evidence contracts/common.md#clear-and-simple-design One read and one atomic write.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A run that served no dependency leaves the record as it was, so a run that ended early does not erase it.
     * @evidence contracts/common.md#meaningful-documentation The prose states when to call it.
     * @evidence contracts/portability.md#os-neutral-implementation Native read, write and rename within the store.
     * @evidence contracts/performance.md#efficient-algorithms Linear in the noted lines.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The record is a hint for later runs.
     * @evidence contracts/performance.md#bound-retention-and-release-resources One record per entry and policy, collected with the store's other files.
     */
    function remember(props) {
        try {
            if (props.canChange?.(props.runDir) === false)
                return;
            const hint = node_path_1.default.join(props.runDir, RuntimeDependencyPrebuild.USED_FILENAME);
            let text;
            if (props.canChange === undefined)
                text = node_fs_1.default.readFileSync(hint, "utf8");
            else {
                const descriptor = openHint(hint, false);
                try {
                    text = node_fs_1.default.readFileSync(descriptor, "utf8");
                }
                finally {
                    node_fs_1.default.closeSync(descriptor);
                }
            }
            const projects = [
                ...new Set(text.split(/\r?\n/).filter((line) => node_path_1.default.isAbsolute(line))),
            ].sort();
            if (projects.length === 0 || props.canChange?.(props.store) === false)
                return;
            const record = recordFile(props.store, props.tsconfig, props.plugins);
            const temporary = `${record}.${process.pid}.${node_crypto_1.default.randomUUID()}.tmp`;
            node_fs_1.default.mkdirSync(props.store, { recursive: true });
            node_fs_1.default.writeFileSync(temporary, JSON.stringify(projects), { flag: "wx" });
            node_fs_1.default.renameSync(temporary, record);
        }
        catch {
            /* Without a record the next run builds dependencies as they load. */
        }
    }
    RuntimeDependencyPrebuild.remember = remember;
    /** Open an ordinary, singly linked hint with append semantics for writers. */
    function openHint(file, append) {
        const entry = node_fs_1.default.lstatSync(file, { throwIfNoEntry: false, bigint: true });
        if (entry !== undefined && (!entry.isFile() || entry.nlink !== 1n))
            throw new Error(`ttsx: unsafe dependency hint: ${file}`);
        const flags = (node_fs_1.default.constants.O_NOFOLLOW ?? 0) | (node_fs_1.default.constants.O_NONBLOCK ?? 0);
        const mode = flags |
            (append
                ? node_fs_1.default.constants.O_APPEND | node_fs_1.default.constants.O_WRONLY
                : node_fs_1.default.constants.O_RDONLY);
        let descriptor;
        if (append && entry === undefined) {
            try {
                descriptor = node_fs_1.default.openSync(file, mode | node_fs_1.default.constants.O_CREAT | node_fs_1.default.constants.O_EXCL, 0o600);
            }
            catch (error) {
                if (error.code !== "EEXIST")
                    throw error;
                const created = node_fs_1.default.lstatSync(file, { bigint: true });
                if (!created.isFile() || created.nlink !== 1n)
                    throw error;
                descriptor = node_fs_1.default.openSync(file, mode);
            }
        }
        else
            descriptor = node_fs_1.default.openSync(file, mode);
        try {
            const opened = node_fs_1.default.fstatSync(descriptor, { bigint: true });
            const current = node_fs_1.default.lstatSync(file, { bigint: true });
            if (!opened.isFile() ||
                opened.nlink !== 1n ||
                !current.isFile() ||
                current.nlink !== 1n ||
                current.dev !== opened.dev ||
                current.ino !== opened.ino)
                throw new Error(`ttsx: unsafe dependency hint: ${file}`);
            return descriptor;
        }
        catch (error) {
            node_fs_1.default.closeSync(descriptor);
            throw error;
        }
    }
    /**
     * Start building the projects the last run of this entry served — or, on the
     * first run before any list is recorded, the transitive workspace
     * `references` exposing TypeScript under the active Node conditions — or
     * return a no-op when none apply. Called before the entry project builds.
     *
     * @param props.runDir The run directory, which holds the run's dependency
     *   cache.
     * @param props.store The runtime build store.
     * @param props.orphanCacheDir The run's orphan store, whose parent names the
     *   run's cache root to the workers, so they build into and look up in the
     *   program's store.
     * @param props.tsconfig The entry project's config.
     * @param props.projectRoot The entry project's root.
     * @param props.systemProjectRoots Consumer boundaries of a system cache.
     * @param props.canChange Current directory qualification for system storage.
     * @param props.plugins The run's plugin policy.
     * @param props.execArgv Node `execArgv` used to read active `--conditions`
     *   for first-run reference seeding (defaults to `process.execArgv`).
     * @param props.unref When true, unref spawned workers so in-process hosts
     *   like `ttsc/register` do not hang awaiting background workers at exit.
     * @param props.environment The environment the program will run under, for
     *   the worker manifest named.
     * @returns A function that stops every worker still running and resolves once
     *   each has exited, plus a synchronous `.sync()` helper for exit hooks.
     * @evidence contracts/common.md#principled-implementation Workers get the program's environment, so their cache keys are the program's; their manifest carries the run's dependency cache, cache root and plugin policy and owns no source, so a worker's builds land in the store the program looks up. First-run reference seeding admits only packages exposing TypeScript under the active Node conditions.
     * @evidence contracts/common.md#clear-and-simple-design Projects are dealt round-robin to bounded parallel workers (4 to 8 by CPU parallelism).
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A missing config drops out of the list; a worker failure is not reported, because the program builds what it needs itself.
     * @evidence contracts/common.md#meaningful-documentation Parameters state their roles and the result's contract.
     * @evidence contracts/portability.md#os-neutral-implementation The current Node executable, an argument array and hidden windows; stopping ends each worker with the compiler it runs.
     * @evidence contracts/performance.md#efficient-algorithms One record read (or reference scan on cold first run) and bounded worker starts.
     * @evidence contracts/performance.md#reuse-equivalent-work See the namespace.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Child handles are held until the returned function joins or synchronously signals them.
     */
    function start(props) {
        const noop = () => Object.assign(async () => undefined, { sync: () => undefined });
        // A prebuild worker never spawns nested prebuild workers even when the
        // inherited NODE_OPTIONS preloads `ttsc/register` alongside a `.ts` module.
        if (process.env.TTSX_RUNTIME_PREBUILD === "1")
            return noop();
        let projects;
        try {
            if (props.canChange?.(props.store) === false)
                return noop();
            const record = recordFile(props.store, props.tsconfig, props.plugins);
            let text;
            if (props.systemProjectRoots === undefined)
                text = node_fs_1.default.readFileSync(record, "utf8");
            else {
                const descriptor = openHint(record, false);
                try {
                    text = node_fs_1.default.readFileSync(descriptor, "utf8");
                }
                finally {
                    node_fs_1.default.closeSync(descriptor);
                }
            }
            const recorded = JSON.parse(text);
            projects = Array.isArray(recorded)
                ? recorded.filter((project) => typeof project === "string" &&
                    node_path_1.default.isAbsolute(project) &&
                    node_fs_1.default.existsSync(project))
                : [];
        }
        catch {
            projects = [];
        }
        const manifest = node_path_1.default.join(props.runDir, "prebuild-manifest.json");
        if (projects.length === 0) {
            projects = (0, workspaceReferenceDependencies_1.workspaceReferenceDependencies)(props.tsconfig, props.execArgv ?? process.execArgv, process.env.NODE_OPTIONS).filter((project) => node_path_1.default.isAbsolute(project) && node_fs_1.default.existsSync(project));
        }
        if (projects.length === 0)
            return noop();
        try {
            (0, writeRuntimeManifest_1.writeRuntimeManifest)(manifest, {
                depCacheDir: node_path_1.default.join(props.runDir, "deps"),
                emitDir: node_path_1.default.join(props.runDir, "prebuild"),
                emittedSources: {},
                orphanCacheDir: props.orphanCacheDir,
                projectRoot: props.projectRoot,
                systemProjectRoots: props.systemProjectRoots,
                rootDir: props.projectRoot,
                ...(props.plugins === false ? { plugins: false } : {}),
            }, props.canChange);
        }
        catch {
            return noop();
        }
        const environment = props.environment(manifest);
        // A worker runs under the program's NODE_OPTIONS, which key its builds.
        // An inspector option there would make each worker open, or wait for, a
        // debugger of its own while the program waits on the worker's lock.
        if (/--(?:inspect|debug)/.test(environment.NODE_OPTIONS ?? ""))
            return noop();
        const workers = [];
        const maxWorkers = Math.min(8, Math.max(4, node_os_1.default.availableParallelism()));
        const count = Math.min(maxWorkers, projects.length);
        for (let index = 0; index < count; ++index) {
            const assigned = projects.filter((_project, position) => position % count === index);
            try {
                const args = [
                    node_path_1.default.join(__dirname, "..", "runtimeDependencyPrebuild.js"),
                    // The worker follows this launcher and ends with it.
                    String(process.pid),
                    ...assigned,
                ];
                const trace = E2ETrace_1.E2ETrace.begin(process.execPath, args, { cwd: props.projectRoot }, "ttsx-dependency-prebuild");
                const worker = ProcessTree_1.ProcessTree.spawn(process.execPath, args, {
                    cwd: props.projectRoot,
                    env: { ...environment, TTSX_RUNTIME_PREBUILD: "1" },
                    stdio: "ignore",
                    windowsHide: true,
                });
                if (props.unref === true)
                    worker.unref();
                E2ETrace_1.E2ETrace.asynchronous(trace, worker);
                worker.on("error", () => undefined);
                workers.push(worker);
            }
            catch {
                /* The program builds this share itself. */
            }
        }
        return Object.assign(async () => {
            await Promise.all(workers.map(ProcessTree_1.ProcessTree.stop));
        }, {
            sync: () => {
                for (const worker of workers)
                    ProcessTree_1.ProcessTree.killSync(worker);
            },
        });
    }
    RuntimeDependencyPrebuild.start = start;
    /** The store record of one entry project's dependency projects. */
    function recordFile(store, tsconfig, plugins) {
        return node_path_1.default.join(store, `${node_crypto_1.default
            .createHash("sha256")
            .update(`${tsconfig}\0${plugins === false ? "plain" : "plugins"}`)
            .digest("hex")}.dependencies.json`);
    }
})(RuntimeDependencyPrebuild || (exports.RuntimeDependencyPrebuild = RuntimeDependencyPrebuild = {}));
//# sourceMappingURL=RuntimeDependencyPrebuild.js.map