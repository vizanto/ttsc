"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runTtsx = runTtsx;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const RuntimeBuildCache_1 = require("../../compiler/internal/build/RuntimeBuildCache");
const RuntimeEmitBundle_1 = require("../../compiler/internal/build/RuntimeEmitBundle");
const resolveTsgo_1 = require("../../compiler/internal/resolveTsgo");
const SidecarEnvironment_1 = require("../../compiler/internal/sharedHost/SidecarEnvironment");
const E2ETrace_1 = require("../../internal/E2ETrace");
const HeldTerminationSignals_1 = require("../../internal/HeldTerminationSignals");
const RuntimeTrash_1 = require("../../internal/RuntimeTrash");
const TtsxNodeOptions_1 = require("../../internal/TtsxNodeOptions");
const SourceBuildCacheLayout_1 = require("../../plugin/internal/source/SourceBuildCacheLayout");
const TtsxEntryOptions_1 = require("./TtsxEntryOptions");
const getCompilerVersionText_1 = require("./getCompilerVersionText");
const parseTtsxCLI_1 = require("./parseTtsxCLI");
const prepareExecution_1 = require("./prepareExecution");
const resolveCacheDir_1 = require("./resolveCacheDir");
const ProcessOwnedDirectory_1 = require("./runtime/ProcessOwnedDirectory");
const RuntimeDependencyPrebuild_1 = require("./runtime/RuntimeDependencyPrebuild");
const checkNodeRuntimeSupport_1 = require("./runtime/checkNodeRuntimeSupport");
const systemRuntimeRunTree_1 = require("./runtime/systemRuntimeRunTree");
const withRuntimeDirectoryLock_1 = require("./runtime/withRuntimeDirectoryLock");
const writeRuntimeManifest_1 = require("./runtime/writeRuntimeManifest");
/**
 * CLI entry point for `ttsx`. Type-checks the owning project via tsgo, emits
 * JavaScript to a PID-isolated temp directory, rewriting relative TypeScript
 * import extensions when the project allows them, and runs the entry as Node's
 * main module in a child of the current Node.js runtime, whose module hooks
 * serve that emit under the source's own path.
 *
 * The launcher holds its platform termination listeners while preparing the
 * project and running its direct program child. A received signal is handled
 * after synchronous preparation yields and cleanup has been attempted; once the
 * launcher has blocked waiting for another process, such as another run's build
 * or a plugin build lock, a signal instead ends it at once until its event loop
 * turns again, and the next run sweeps the run it leaves. While the program
 * runs, `SIGTERM` and `SIGHUP`, which a supervisor or container runtime can
 * send to the launcher's pid alone, are forwarded to that child; `SIGINT` from
 * a terminal already reaches the whole process group, so it is not delivered a
 * second time. Runtime-directory removal is attempted only when the cooperative
 * ownership record is abandoned or unowned; unknown or live ownership defers
 * it. A reported child signal is re-raised on the launcher under the platform's
 * signal behavior, with failure to self-signal exiting as status 1. This is not
 * recursive process-tree termination or a descendant-close receipt.
 *
 * @param argv - Command-line arguments (defaults to `process.argv.slice(2)`).
 * @returns The program's reported exit code, or `2` on a launcher-level error.
 *   A reported asynchronous spawn error returns `1`. A child signal initiates
 *   self-signalling instead of certifying a normally settled promise or
 *   descendant termination.
 * @evidence contracts/common.md#principled-implementation The shared flag parser separates compiler options from entry argv; TypeScript entries use a checked emit manifest and JavaScript entries install the runtime preload, then Node loads the original entry as its main module.
 * @evidence contracts/common.md#clear-and-simple-design Parsing, preparation, child execution and signal ownership have separate helpers; launcher finally removes its listeners while prepared-entry cleanup attempts relinquishment/removal. Program execution records spawn errors and joins direct child close before releasing output; descendant ownership remains independently protected.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unsupported build/watch modes and JavaScript-only configuration flags are rejected explicitly; supported Node preloads carry runtime hooks without replacing foreign globals or fabricating a successful child exit.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain execution identity, signal policy, cleanup and exit effects; helper comments distinguish program argv, preload order and best-effort cleanup.
 * @evidence contracts/portability.md#os-neutral-implementation Native path APIs resolve entries/preloads, spawn receives the current Node executable and argument array, and Windows signal limitations are isolated in LauncherSignals rather than assuming POSIX process behavior.
 * @evidence contracts/performance.md#efficient-algorithms Argument/name/preload text processing and native entry/cache/compiler resolution precede the final program child. TypeScript preparation delegates compilation and serializes/writes its full manifest; helpers can launch their own children. Final program stdio is inherited without parent output buffering or polling; cleanup adds lock/owner-record/native removal costs beyond argv count.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each invocation owns an effectful program run and fresh arguments; reusable compiler generations belong to prepareExecution and the runtime build owners.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources One program run retains its child and fixed platform signal-listener set; helpers own additional preparation resources. Finally removes launcher listeners and attempts output relinquishment/removal under the cooperative lock; live or unknown owner claims and native failures can retain storage. Direct child close is joined before cleanup but does not establish descendant settlement. Opt-in cleanup observations report only the actual computed ownership, removal/retention branch and caught native error without repeating those decisions, and an unresponsive program child has no forced-kill deadline here.
 */
async function runTtsx(argv = process.argv.slice(2)) {
    const signals = new LauncherSignals();
    try {
        return await run(argv, signals);
    }
    catch (error) {
        process.stderr.write(`${formatError(error)}\n`);
        // A signal that interrupted the synchronous preparation is still pending:
        // its listener runs once the event loop turns.
        await settleSignals();
        signals.raiseReceived();
        return 2;
    }
    finally {
        signals.dispose();
    }
}
async function run(argv, signals) {
    const parsed = (0, parseTtsxCLI_1.parseTtsxCLI)(argv);
    if (parsed === "help") {
        printHelp();
        return 0;
    }
    if (parsed === "version") {
        process.stdout.write(`${(0, getCompilerVersionText_1.getCompilerVersionText)().replace(/^ttsc\b/, "ttsx")}\n`);
        return 0;
    }
    // Refuse an unsupported Node.js before type-checking and spawning the child:
    // the child inherits this process's Node version, so an early diagnostic here
    // pre-empts both the Node 18 `--disable-warning` rejection and the Node 20
    // missing-`registerHooks` TypeError with one actionable message. `--help` and
    // `--version` are handled above so they still print on any Node.
    const nodeSupport = (0, checkNodeRuntimeSupport_1.checkNodeRuntimeSupport)(process.versions.node);
    if (nodeSupport !== null) {
        process.stderr.write(`ttsx: ${nodeSupport}\n`);
        return 2;
    }
    const cwd = node_path_1.default.resolve(parsed.cwd ?? process.cwd());
    const entry = node_path_1.default.resolve(cwd, parsed.entry);
    if (!node_fs_1.default.existsSync(entry)) {
        process.stderr.write(`ttsx: entry not found: ${entry}\n`);
        return 2;
    }
    if (!isTypeScriptEntry(entry)) {
        return runJavaScriptEntry(parsed, cwd, entry, signals);
    }
    // Dependency projects the last run of this entry served are built beside
    // the entry project, instead of one after another as the program first
    // imports each (samchon/ttsc#1859), and this run's list replaces the last.
    const dependencies = { stop: async () => undefined };
    const startDependencies = (run) => {
        const store = run.runtimeBuildCacheDir;
        if (parsed.noCache ||
            store === undefined ||
            run.canChangeRuntimeRun?.(store) === false)
            return;
        const plugins = parsed.noPlugins ? false : undefined;
        dependencies.stop = RuntimeDependencyPrebuild_1.RuntimeDependencyPrebuild.start({
            runDir: run.processDir,
            store,
            orphanCacheDir: run.orphanCacheDir,
            tsconfig: run.tsconfig,
            projectRoot: run.projectRoot,
            systemProjectRoots: run.systemProjectRoots,
            canChange: run.canChangeRuntimeRun,
            plugins,
            environment: (manifest) => runtimeEnvironment(parsed, {
                projectRoot: run.projectRoot,
                manifest,
                runDir: run.processDir,
                cacheDir: run.cacheDir,
                systemProjectRoots: run.systemProjectRoots,
            }),
        });
        dependencies.remember = () => {
            if (run.canChangeRuntimeRun?.(store) === false)
                return;
            RuntimeDependencyPrebuild_1.RuntimeDependencyPrebuild.remember({
                runDir: run.processDir,
                store,
                tsconfig: run.tsconfig,
                plugins,
                canChange: run.canChangeRuntimeRun,
            });
        };
        dependencies.release = () => {
            if (node_fs_1.default.existsSync(run.processDir))
                removeRuntimeOutput(run.processDir, run.cacheDir, run.canChangeRuntimeRun, run.systemProjectRoots);
        };
    };
    let prepared;
    try {
        prepared = (0, prepareExecution_1.prepareExecution)(entry, {
            binary: parsed.binary,
            cacheDir: (0, resolveCacheDir_1.resolveCacheDir)(cwd, parsed.cacheDir),
            checkers: parsed.checkers,
            cwd,
            env: parsed.noCache ? { TTSX_DISABLE_CACHE: "1" } : undefined,
            onRuntimeDirectory: startDependencies,
            passthrough: parsed.tsgoFlags,
            // `--no-plugins` builds the entry's owning project with plugin
            // discovery and loading disabled. ttsc's own config loaders use it
            // when they evaluate a `*.config.ts` through ttsx: that build only
            // needs to type-check and run the config file, so loading the host
            // project's transform/check plugins (`@nestia/core`, `typia`, …)
            // would be both wasteful and wrong — those plugins impose project
            // requirements (e.g. `strict` mode) the ephemeral config-loader
            // tsconfig deliberately does not satisfy.
            plugins: parsed.noPlugins ? false : undefined,
            project: parsed.project,
            runtimeCache: !parsed.noCache,
            singleThreaded: parsed.singleThreaded,
        });
    }
    catch (error) {
        // Preparation leaves a run its prebuild workers still own; once they are
        // stopped, it goes, and the dependency builds they took from the store go
        // back to it.
        await dependencies.stop();
        dependencies.release?.();
        throw error;
    }
    await settleSignals();
    if (signals.received !== undefined) {
        // The signal arrived while the project was prepared. Preparation has
        // finished cleaning up its own files; the runtime output goes now.
        await dependencies.stop();
        removeRuntimeOutput(prepared.cleanupDir, prepared.runtimeCacheDir, prepared.canChangeRuntimeRun, prepared.systemProjectRoots);
        signals.raiseReceived();
    }
    return runPreparedEntry(parsed, prepared, cwd, entry, signals, dependencies);
}
/**
 * The environment a run's program executes under, and its dependency prebuild
 * workers with their own manifest: the inherited environment with the runtime
 * hooks preloaded, the compiler this run resolved, and the run's channels. A
 * worker must see exactly the program's environment, because the variables the
 * program's processes read are part of every runtime build key.
 */
function runtimeEnvironment(parsed, run) {
    const environment = {
        ...process.env,
        ...(parsed.noCache ? { TTSX_DISABLE_CACHE: "1" } : {}),
        // ttsc's own helpers run with what the user passed (#1740).
        ...TtsxNodeOptions_1.TtsxNodeOptions.give(process.env, appendNodeOption(prependNodeOption(process.env.NODE_OPTIONS, `--require ${JSON.stringify(node_path_1.default.join(__dirname, "runtimeOwnerPreload.js"))}`), `--require ${JSON.stringify(node_path_1.default.join(__dirname, "runtimeHookPreload.js"))}`)),
        // The compiler this run resolved, which already honours an inherited
        // `TTSC_TSGO_BINARY` when no `--binary` was given.
        TTSC_TSGO_BINARY: (0, resolveTsgo_1.resolveTsgo)({
            binary: parsed.binary,
            cwd: run.projectRoot,
        }).binary,
        TTSX_RUNTIME_MANIFEST: run.manifest,
        TTSX_RUNTIME_CACHE_DIR: run.cacheDir,
        TTSX_RUNTIME_RUN_DIR: run.runDir,
        TTSX_RUNTIME_RUNS_DIR: node_path_1.default.dirname(run.runDir),
    };
    SidecarEnvironment_1.SidecarEnvironment.write(environment, "TTSX_RUNTIME_SYSTEM_PROJECTS", run.systemProjectRoots === undefined
        ? undefined
        : JSON.stringify(run.systemProjectRoots));
    return environment;
}
function formatError(error) {
    if (error instanceof Error) {
        return error.message;
    }
    return String(error);
}
/** Whether the entry is a TypeScript source, which ttsx checks and builds. */
function isTypeScriptEntry(entry) {
    return [".ts", ".tsx", ".mts", ".cts"].some((extension) => entry.endsWith(extension));
}
function printHelp() {
    process.stdout.write([
        "ttsx — TypeScript runner provided by ttsc.",
        "",
        "Usage:",
        "  ttsx [options] <entry> [argv...]",
        "",
        "Options:",
        "  -P, --project <file>   Use an explicit tsconfig.json",
        "  --cwd <dir>            Resolve entry/project relative to this directory",
        "  --cache-dir <dir>      Override the runner and source-plugin cache root",
        "  --no-cache             Disable persistent runtime project emit reuse",
        "  --binary <path>        Use an explicit tsgo binary",
        "  --no-plugins           Build the project without ttsc plugins",
        "  -r, --require <module> Preload a module before the entrypoint",
        "  --singleThreaded       Run TypeScript-Go single-threaded (one checker)",
        "  --checkers <n>         Type-checker pool size (default: TypeScript-Go's)",
        "  -h, --help             Show this help",
        "  -v, --version          Print the runner version",
        "",
        "  Any other flag before the entry is forwarded to tsgo, so options like",
        "  --strict apply to the type-check (e.g. ttsx --strict src/index.ts).",
        "  Everything after the entry is the program's own argv, --help and",
        "  --version included. --watch is not supported before the entry.",
        "  A JavaScript entry runs under the same runtime as node --require",
        "  ttsc/register: each TypeScript file it reaches is checked and built",
        "  through its own project.",
        "",
        "Examples:",
        "  ttsx src/index.ts",
        "  ttsx --project tsconfig.json src/index.ts -- --port 3000",
    ].join("\n"));
    process.stdout.write("\n");
}
/**
 * Append a Node flag to an existing `NODE_OPTIONS` value (or start one). Used
 * to propagate the runtime-hook installer into every child process the program
 * spawns, so workers launched as `node worker.ts` inherit the source loader.
 */
function appendNodeOption(existing, option) {
    return existing && existing.trim().length !== 0
        ? `${existing} ${option}`
        : option;
}
/** Run an owner claim before inherited preloads and the program's own code. */
function prependNodeOption(existing, option) {
    return existing && existing.trim().length !== 0
        ? `${option} ${existing}`
        : option;
}
/**
 * Run a JavaScript entry as Node's main module under the runtime
 * `ttsc/register` installs.
 *
 * A JavaScript entry, such as a CLI's bin script run so that the TypeScript
 * configuration and sources it loads are served, has no project to check up
 * front: every TypeScript file it reaches enters the runtime as a root and is
 * checked and built through its own project, as under `node --require
 * ttsc/register`. The preload goes on `NODE_OPTIONS`, so the processes the
 * program starts inherit it. The options that only configure the up-front build
 * of a TypeScript entry are refused rather than ignored.
 */
async function runJavaScriptEntry(parsed, cwd, entry, signals) {
    const unsupported = TtsxEntryOptions_1.TtsxEntryOptions.unsupportedJavaScriptBuildOptions(parsed);
    if (unsupported.length !== 0) {
        process.stderr.write(`ttsx: ${unsupported.join(", ")} configure${unsupported.length === 1 ? "s" : ""} the up-front build of a TypeScript entry, and ${node_path_1.default.basename(entry)} is JavaScript; set compiler options in the tsconfig.json that owns the TypeScript it loads\n`);
        return 2;
    }
    const args = [
        "--disable-warning=ExperimentalWarning",
        ...parsed.preload.flatMap((preload) => [
            "-r",
            TtsxEntryOptions_1.TtsxEntryOptions.resolvePreload(cwd, preload),
        ]),
        entry,
        ...parsed.passthrough,
    ];
    const env = {
        ...process.env,
        ...(parsed.noCache ? { TTSX_DISABLE_CACHE: "1" } : {}),
        // ttsc's own helpers run with what the user passed (#1740).
        ...TtsxNodeOptions_1.TtsxNodeOptions.give(process.env, appendNodeOption(process.env.NODE_OPTIONS, `--require ${JSON.stringify(node_path_1.default.join(__dirname, "..", "..", "register.js"))}`)),
        ...(parsed.binary !== undefined
            ? { TTSC_TSGO_BINARY: node_path_1.default.resolve(cwd, parsed.binary) }
            : {}),
    };
    return runProgram(args, env, cwd, signals);
}
/**
 * Run the TypeScript entry from source in a child Node process whose runtime
 * module hooks serve the already-built entry project and build raw `.ts`
 * dependencies on demand.
 *
 * The child is `node [-r preload...] <source-entry> <argv...>`, with the
 * runtime-hook preload on `NODE_OPTIONS` ahead of every user preload. The entry
 * is Node's own main module, exactly as under `node <entry>` or `node -r
 * ttsc/register <entry>`: `require.main === module` and `import.meta.main` hold
 * in it, `process.argv` is Node's own, and an error thrown while it evaluates
 * reaches `process.on("uncaughtException")` and Node's exit status, never a
 * bootstrap module that loads it. A runtime manifest pins the entry project's
 * emit for the hooks; `TTSC_TSGO_BINARY` lets dependency builds find tsgo
 * without re-resolving it from inside the hook.
 */
async function runPreparedEntry(parsed, execution, cwd, sourceEntry, signals, dependencies) {
    let cleaned = false;
    // Earlier runs' retired directories are deleted while this program runs,
    // time the launcher only waits; the deletion stops when the program ends.
    let stopDrain;
    const cleanup = () => {
        stopDrain?.();
        if (cleaned)
            return;
        cleaned = true;
        removeRuntimeOutput(execution.cleanupDir, execution.runtimeCacheDir, execution.canChangeRuntimeRun, execution.systemProjectRoots);
    };
    try {
        const depCacheDir = node_path_1.default.join(execution.cleanupDir, "deps");
        const manifestPath = node_path_1.default.join(execution.cleanupDir, "runtime-manifest.json");
        (0, writeRuntimeManifest_1.writeRuntimeManifest)(manifestPath, {
            depCacheDir,
            emitDir: execution.emitDir,
            bundledOutputs: execution.bundledOutputs,
            emittedSources: execution.emittedSources,
            emittedSourceProofFailures: execution.emittedSourceProofFailures,
            entryFile: execution.entryFile,
            entrySource: execution.entrySource,
            tsconfig: execution.tsconfig,
            outputs: execution.outputs,
            moduleOptions: execution.moduleOptions,
            orphanCacheDir: execution.orphanCacheDir,
            ...(parsed.noPlugins ? { plugins: false } : {}),
            projectRoot: execution.projectRoot,
            systemProjectRoots: execution.systemProjectRoots,
            rootDir: execution.rootDir,
        }, execution.canChangeRuntimeRun);
        const args = [
            "--disable-warning=ExperimentalWarning",
            ...parsed.preload.flatMap((preload) => [
                "-r",
                TtsxEntryOptions_1.TtsxEntryOptions.resolvePreload(cwd, preload),
            ]),
            sourceEntry,
            ...parsed.passthrough,
        ];
        const runtimeEnv = runtimeEnvironment(parsed, {
            projectRoot: execution.projectRoot,
            manifest: manifestPath,
            runDir: execution.cleanupDir,
            cacheDir: execution.runtimeCacheDir,
            systemProjectRoots: execution.systemProjectRoots,
        });
        const drains = [execution.runtimeCacheDir, execution.runtimeBuildCacheDir]
            .filter((parent) => parent !== undefined)
            .map((parent) => RuntimeTrash_1.RuntimeTrash.drain(parent, execution.canChangeRuntimeRun));
        stopDrain = () => drains.forEach((stop) => stop());
        // Fresh entry builds are stored while the program runs, one bounded step
        // per turn of the event loop and one build after another, so a cache miss
        // starts the program as soon as an uncached run would
        // (samchon/ttsc#1859). A program that ends first parks the rest, and the
        // next run that needs a build publishes it.
        const publications = execution.publications;
        let publishing = publications.length !== 0;
        const published = (async () => {
            for (const publication of publications)
                while (publishing) {
                    await new Promise((resolve) => setImmediate(resolve));
                    if (!publishing)
                        return;
                    const progress = publication.step();
                    if (progress === true)
                        break;
                    if (progress !== false)
                        await progress;
                }
        })();
        return await runProgram(args, runtimeEnv, cwd, signals, {
            afterClose: async () => {
                publishing = false;
                await published;
                for (const publication of publications)
                    publication.park();
                // Workers still building serve no one any more; they are joined
                // before the run directory goes, and this run's list is kept.
                await dependencies.stop();
                dependencies.remember?.();
                cleanup();
            },
        });
    }
    finally {
        await dependencies.stop();
        cleanup();
    }
}
/**
 * Run the program in a child of the current Node.js runtime and end the way it
 * ended: with its exit code, or by re-raising the signal that killed it.
 * `afterClose` runs after direct child close, before the signal is re-raised.
 * Spawn errors retain their original outcome through that same close boundary.
 * An exit notification alone does not settle the child handles or output
 * users.
 */
async function runProgram(args, env, cwd, signals, hooks = {}) {
    const trace = E2ETrace_1.E2ETrace.begin(process.execPath, args, { cwd }, "ttsx-runtime");
    const child = (0, node_child_process_1.spawn)(process.execPath, args, {
        cwd,
        env,
        stdio: "inherit",
        windowsHide: true,
    });
    E2ETrace_1.E2ETrace.asynchronous(trace, child);
    signals.forwardTo(child);
    const outcome = await new Promise((resolve) => {
        let error;
        child.once("error", (cause) => {
            error = cause;
        });
        child.once("close", (code, signal) => resolve({ code, signal, error }));
    });
    await hooks.afterClose?.();
    if (outcome.error !== undefined) {
        process.stderr.write(`${outcome.error.message}\n`);
        return 1;
    }
    if (outcome.signal !== null) {
        signals.raise(outcome.signal);
    }
    return outcome.code ?? 1;
}
/**
 * Let one turn of the event loop pass, so a signal that arrived while
 * synchronous work blocked the loop reaches its listener before the launcher
 * decides how to end.
 */
function settleSignals() {
    return new Promise((resolve) => setImmediate(resolve));
}
/**
 * The launcher's hold on the termination signals for the life of one run.
 *
 * Listening at all is what keeps an unhandled `SIGINT` or `SIGTERM` from
 * killing the launcher mid-way, before `finally` blocks remove what it wrote. A
 * signal is recorded, forwarded to the program when one is running and the
 * signal is one only the launcher received, and re-raised on the launcher once
 * everything is cleaned up, with the listeners removed so the default action
 * ends the process with that signal.
 */
class LauncherSignals {
    /** The first termination signal received, if any. */
    received;
    child;
    releases = [];
    /**
     * Start holding every termination signal of this platform. A synchronous wait
     * for another process sets the hold aside until the event loop turns again
     * (HeldTerminationSignals), so a signal then ends the launcher at once.
     */
    constructor() {
        for (const signal of TERMINATION_SIGNALS)
            this.releases.push(HeldTerminationSignals_1.HeldTerminationSignals.hold(signal, () => {
                this.received ??= signal;
                if (signal !== "SIGINT")
                    this.deliver(signal);
            }));
    }
    /** Forward the signals only the launcher receives to the running program. */
    forwardTo(child) {
        this.child = child;
        if (this.received !== undefined && this.received !== "SIGINT") {
            this.deliver(this.received);
        }
    }
    /** Re-raise the signal received so far, if any. */
    raiseReceived() {
        if (this.received !== undefined)
            this.raise(this.received);
    }
    /** End the launcher with `signal`, as the program it ran ended. */
    raise(signal) {
        this.dispose();
        try {
            process.kill(process.pid, signal);
        }
        catch {
            // A signal this platform cannot send to itself (Windows emulates only a
            // few) still has to end the run as a failure.
            process.exit(1);
        }
    }
    /** Stop listening, restoring each signal's default action. */
    dispose() {
        for (const release of this.releases.splice(0))
            release();
    }
    deliver(signal) {
        const child = this.child;
        if (child !== undefined &&
            child.exitCode === null &&
            child.signalCode === null) {
            child.kill(signal);
        }
    }
}
/**
 * Signals that end a process by default and that ttsx holds for cleanup.
 * Windows has no `SIGHUP`, and Node emulates only `SIGINT` and `SIGBREAK` there
 * as signals a process can listen to.
 */
const TERMINATION_SIGNALS = process.platform === "win32"
    ? ["SIGINT", "SIGBREAK"]
    : ["SIGINT", "SIGTERM", "SIGHUP"];
function removeRuntimeOutput(directory, runtimeCacheDir, canChange, systemProjectRoots) {
    const observe = E2ETrace_1.E2ETrace.runtimeCleanup(directory, runtimeCacheDir);
    let stage = "lock";
    try {
        if (canChange?.(directory) === false)
            return;
        const remove = () => {
            observe?.("lock-entered");
            if (canChange?.(directory) === false)
                return;
            stage = "relinquish";
            ProcessOwnedDirectory_1.ProcessOwnedDirectory.relinquish(directory);
            stage = "ownership";
            const ownership = ProcessOwnedDirectory_1.ProcessOwnedDirectory.ownership(directory, false, observe === undefined
                ? undefined
                : (observation) => observe("owner-observation", undefined, undefined, observation));
            observe?.("ownership", ownership);
            if (ownership === "abandoned" || ownership === "unowned") {
                const tree = (0, systemRuntimeRunTree_1.systemRuntimeRunTree)(directory, canChange);
                if (tree === "protected")
                    return;
                stage = "remove";
                // Builds its processes did not store move into the store first, for
                // the next run that needs them.
                RuntimeBuildCache_1.RuntimeBuildCache.parkRequested(directory, node_path_1.default.join(runtimeCacheDir, SourceBuildCacheLayout_1.SourceBuildCacheLayout.RUNTIME_BUILD_CACHE_DIRNAME), canChange);
                // Retired by one rename, its files are deleted while a later run's
                // program executes, instead of holding this exit (samchon/ttsc#1859).
                RuntimeEmitBundle_1.RuntimeEmitBundle.release();
                if (tree === "emitted-marker" ||
                    !RuntimeTrash_1.RuntimeTrash.retire(directory, runtimeCacheDir, canChange))
                    node_fs_1.default.rmSync(directory, { force: true, recursive: true });
                observe?.("removed", ownership);
            }
            else {
                observe?.("retained", ownership);
            }
            stage = "lock-release";
        };
        (0, withRuntimeDirectoryLock_1.withRuntimeDirectoryLock)(runtimeCacheDir, remove, systemProjectRoots);
        observe?.("completed");
    }
    catch (error) {
        observe?.(stage, undefined, error);
        // Best effort: cleanup must not replace the child process exit status.
    }
}
//# sourceMappingURL=runTtsx.js.map