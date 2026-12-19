"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_worker_threads_1 = require("node:worker_threads");
const serializeCompilerError_1 = require("../../../internal/serializeCompilerError");
const PluginContentIdentities_1 = require("./PluginContentIdentities");
const pluginBuildEnvironment_1 = require("./pluginBuildEnvironment");
/**
 * Observe one requested native toolchain environment on the exclusive worker.
 * Explicit environment values reach every Go/toolchain reader; no caller
 * process globals are written. Only actual readings and pre-read witnesses
 * cross the worker boundary, and failures retain their real error details. A
 * request that names its project lets this isolate prove the SDK and the
 * executables from the plugin cache's records instead of their bytes (#1722).
 */
node_worker_threads_1.parentPort?.on("message", (request) => {
    try {
        const witness = new Map();
        const identities = request.projectRoot === undefined
            ? undefined
            : PluginContentIdentities_1.PluginContentIdentities.open({
                projectRoot: request.projectRoot,
                env: request.env,
                sources: [request.directory],
            });
        node_worker_threads_1.parentPort.postMessage({
            environment: (0, pluginBuildEnvironment_1.pluginBuildEnvironment)(request.directory, request.env, witness, identities, undefined, request.projectRoot),
            witness,
        });
    }
    catch (error) {
        node_worker_threads_1.parentPort.postMessage({ thrown: (0, serializeCompilerError_1.serializeCompilerError)(error) });
    }
});
//# sourceMappingURL=pluginBuildEnvironmentWorker.js.map