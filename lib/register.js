"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const RuntimeBuildCache_1 = require("./compiler/internal/build/RuntimeBuildCache");
const RuntimeEmitBundle_1 = require("./compiler/internal/build/RuntimeEmitBundle");
const SidecarEnvironment_1 = require("./compiler/internal/sharedHost/SidecarEnvironment");
const prepareExecution_1 = require("./launcher/internal/prepareExecution");
const RuntimeDependencyPrebuild_1 = require("./launcher/internal/runtime/RuntimeDependencyPrebuild");
const installRuntimeHooks_1 = require("./launcher/internal/runtime/installRuntimeHooks");
const runtimeRunKey_1 = require("./launcher/internal/runtime/runtimeRunKey");
const systemRuntimeRunTree_1 = require("./launcher/internal/runtime/systemRuntimeRunTree");
const withRuntimeDirectoryLock_1 = require("./launcher/internal/runtime/withRuntimeDirectoryLock");
const writeRuntimeManifest_1 = require("./launcher/internal/runtime/writeRuntimeManifest");
const cleanupDirectories = new Map();
let runtimeSequence = 0;
/**
 * Prepare one TypeScript root with the same checked compiler pipeline as ttsx,
 * then expose its transient emit to the already-installed runtime hooks.
 *
 * The process-run key and sequence distinguish prepared roots. Installed hooks
 * own same-root reuse; this adapter only transfers the existing emit manifest.
 * Each prepared directory is retained until host exit, so long sessions can
 * accumulate roots without an earlier eviction boundary.
 *
 * The program runs in this process, so nothing here advances a build's
 * publication while it runs. Each fresh build is instead saved to be parked
 * when the host exits, which lets another run needing the same build go on at
 * once instead of waiting for this host to end. Parallel dependency prebuild
 * workers start beside the entry build (seeded from prior runs or referenced
 * workspace packages exporting TypeScript under the active Node conditions) and
 * are unref'd so short-lived processes exit immediately.
 */
function prepareEntry(filename) {
    let stopDependencies;
    let rememberDependencies;
    let execution;
    try {
        execution = (0, prepareExecution_1.prepareExecution)(filename, {
            runtimeCacheKey: `register-${(0, runtimeRunKey_1.runtimeRunKey)()}-${++runtimeSequence}`,
            parkRuntimeBuilds: true,
            onRuntimeDirectory: (run) => {
                const store = run.runtimeBuildCacheDir;
                if (store === undefined ||
                    process.env.TTSX_DISABLE_CACHE === "1" ||
                    process.env.TTSC_PLUGIN_DESCRIPTOR_LOAD === "1" ||
                    run.canChangeRuntimeRun?.(store) === false)
                    return;
                stopDependencies = RuntimeDependencyPrebuild_1.RuntimeDependencyPrebuild.start({
                    runDir: run.processDir,
                    store,
                    orphanCacheDir: run.orphanCacheDir,
                    tsconfig: run.tsconfig,
                    projectRoot: run.projectRoot,
                    systemProjectRoots: run.systemProjectRoots,
                    canChange: run.canChangeRuntimeRun,
                    plugins: undefined,
                    unref: true,
                    environment: (manifest) => registerPrebuildEnvironment(run, manifest),
                });
                rememberDependencies = () => {
                    if (run.canChangeRuntimeRun?.(store) === false)
                        return;
                    RuntimeDependencyPrebuild_1.RuntimeDependencyPrebuild.remember({
                        runDir: run.processDir,
                        store,
                        tsconfig: run.tsconfig,
                        plugins: undefined,
                        canChange: run.canChangeRuntimeRun,
                    });
                };
            },
        });
    }
    catch (error) {
        stopDependencies?.sync();
        throw error;
    }
    const manifest = {
        depCacheDir: node_path_1.default.join(execution.cleanupDir, "deps"),
        runDir: execution.cleanupDir,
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
        projectRoot: execution.projectRoot,
        systemProjectRoots: execution.systemProjectRoots,
        rootDir: execution.rootDir,
    };
    cleanupDirectories.set(execution.cleanupDir, {
        canChange: execution.canChangeRuntimeRun,
        runtimeRoot: execution.runtimeCacheDir,
        buildStore: execution.runtimeBuildCacheDir,
        systemProjectRoots: execution.systemProjectRoots,
        stopDependencies,
        rememberDependencies,
    });
    if (execution.canChangeRuntimeRun !== undefined)
        (0, writeRuntimeManifest_1.writeRuntimeManifest)(node_path_1.default.join(execution.cleanupDir, "runtime-manifest.json"), manifest, execution.canChangeRuntimeRun);
    return manifest;
}
/**
 * Environment handed to a `ttsc/register` dependency prebuild worker: exact
 * host `process.env` plus only the unkeyed `TTSX_RUNTIME_*` run channels, so
 * every worker's `runtimeBuildEnvironment` cache key matches the host process.
 */
function registerPrebuildEnvironment(run, manifest) {
    const environment = {
        ...process.env,
        TTSX_RUNTIME_MANIFEST: manifest,
        TTSX_RUNTIME_CACHE_DIR: run.cacheDir,
        TTSX_RUNTIME_RUN_DIR: run.processDir,
        TTSX_RUNTIME_RUNS_DIR: node_path_1.default.dirname(run.processDir),
    };
    SidecarEnvironment_1.SidecarEnvironment.write(environment, "TTSX_RUNTIME_SYSTEM_PROJECTS", run.systemProjectRoots === undefined
        ? undefined
        : JSON.stringify(run.systemProjectRoots));
    return environment;
}
/**
 * Remove every register-owned transient emit when the JavaScript host exits.
 * Cleanup is best-effort and does not override the host's exit status.
 *
 * Each recorded tree is visited once. Any still-running dependency prebuild
 * workers are signalled synchronously, the run's served dependency projects are
 * saved for future starts, and the builds its preparation saved for parking,
 * fresh or adopted, move into the build store first, under the system cache
 * lock for a system cache. Failed cleanup may leave disk output, and abrupt
 * process termination can bypass this callback.
 */
function cleanupRuntimeOutputs() {
    RuntimeEmitBundle_1.RuntimeEmitBundle.release();
    for (const [directory, { canChange, runtimeRoot, buildStore, systemProjectRoots, stopDependencies, rememberDependencies, },] of cleanupDirectories) {
        try {
            stopDependencies?.sync();
            rememberDependencies?.();
            const remove = () => {
                if ((0, systemRuntimeRunTree_1.systemRuntimeRunTree)(directory, canChange) === "protected")
                    return;
                if (buildStore !== undefined)
                    RuntimeBuildCache_1.RuntimeBuildCache.parkRequested(directory, buildStore, canChange);
                node_fs_1.default.rmSync(directory, { force: true, recursive: true });
            };
            if (canChange !== undefined) {
                if (canChange(directory))
                    (0, withRuntimeDirectoryLock_1.withRuntimeDirectoryLock)(runtimeRoot, remove, systemProjectRoots);
            }
            else
                remove();
        }
        catch {
            // Best effort: cleanup must not replace the host process exit status.
        }
    }
    cleanupDirectories.clear();
}
process.once("exit", cleanupRuntimeOutputs);
(0, installRuntimeHooks_1.installRuntimeHooks)({ prepareEntry });
//# sourceMappingURL=register.js.map