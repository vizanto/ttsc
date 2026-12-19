"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Entry of the worker threads {@link transformProjectInWorker} runs project
 * transforms on.
 *
 * Each message is one {@link TransformProjectWorkerRequest}. The thread adopts
 * the request's environment, runs the synchronous transform, and answers with a
 * {@link TransformProjectWorkerReply}. A thread serves one request at a time and
 * stays alive for the next, so the in-process caches plugin loading builds stay
 * warm across generations, as they would on the calling thread. The request's
 * resident line lets the transform ask the calling thread's resident hosts for
 * its native generation.
 */
const node_worker_threads_1 = require("node:worker_threads");
const CompilerContextSnapshot_1 = require("../../internal/CompilerContextSnapshot");
const serializeCompilerError_1 = require("../../internal/serializeCompilerError");
const SidecarEnvironment_1 = require("./sharedHost/SidecarEnvironment");
const transformProjectInMemory_1 = require("./transformProjectInMemory");
node_worker_threads_1.parentPort?.on("message", (request) => {
    adoptEnvironment(request.env);
    let reply;
    try {
        reply = {
            output: (0, transformProjectInMemory_1.transformProjectInMemory)(CompilerContextSnapshot_1.CompilerContextSnapshot.restorePlugins(request.context, request.serializedPlugins), request.resident),
        };
    }
    catch (error) {
        reply = {
            thrown: (0, serializeCompilerError_1.serializeCompilerError)(error),
        };
    }
    node_worker_threads_1.parentPort.postMessage(reply);
});
/** Adopt native environment names on this isolated thread, dropping stale state. */
function adoptEnvironment(env) {
    SidecarEnvironment_1.SidecarEnvironment.replace(process.env, env);
}
//# sourceMappingURL=transformProjectWorker.js.map