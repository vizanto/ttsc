"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_url_1 = require("node:url");
const node_worker_threads_1 = require("node:worker_threads");
const SidecarEnvironment_1 = require("../../compiler/internal/sharedHost/SidecarEnvironment");
const E2ETrace_1 = require("../../internal/E2ETrace");
const OwnedSynchronousProcess_1 = require("../../internal/OwnedSynchronousProcess");
const SourceNativeRetirement_1 = require("../../internal/SourceNativeRetirement");
const restoreCompilerError_1 = require("../../internal/restoreCompilerError");
const serializeCompilerError_1 = require("../../internal/serializeCompilerError");
const resolveCapabilityPlugins_1 = require("../resolveCapabilityPlugins");
const decodeCapabilityCommandReply_1 = require("./decodeCapabilityCommandReply");
/**
 * Keep original capability proof closures on their synchronous SDK thread. Each
 * task's native commands rendezvous with the parent process owner, while shared
 * cancellation wakes payload sleeps and rejects only after cleanup.
 */
const proofs = new Map();
let nextHandle = 0;
let queue = Promise.resolve();
node_worker_threads_1.parentPort?.on("message", (request) => {
    if (request.kind === "discard") {
        proofs.delete(request.handle);
        return;
    }
    queue = queue
        .then(() => handle(request))
        .catch((error) => {
        // An unrecoverable protocol write must retire this owner, rather than leave
        // a live thread whose queue can never produce another terminal reply.
        node_worker_threads_1.parentPort.close();
        throw error;
    });
});
async function handle(request) {
    if (request.kind === "close") {
        proofs.clear();
        node_worker_threads_1.parentPort.close();
        return;
    }
    const retirements = new Set();
    const ownershipFailures = [];
    let value;
    let thrown;
    let createdHandle;
    try {
        adoptEnvironment(request.env);
        const scope = SourceNativeRetirement_1.SourceNativeRetirement.createScope(request.taskToken);
        value = SourceNativeRetirement_1.SourceNativeRetirement.run(scope, () => OwnedSynchronousProcess_1.OwnedSynchronousProcess.run({
            cancel: request.cancel,
            retirements,
            failures: ownershipFailures,
            launch: (command, args, options) => commandRelay(request, command, args, options),
        }, () => {
            if (request.kind === "resolve") {
                const result = (0, resolveCapabilityPlugins_1.resolveCapabilityPluginResolution)(request.options);
                OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
                const handle = ++nextHandle;
                createdHandle = handle;
                proofs.set(handle, result);
                return { handle, status: result.status, plugins: result.plugins };
            }
            if (request.kind === "release") {
                proofs.delete(request.handle);
                return undefined;
            }
            return proofs.get(request.handle)?.isCurrent() ?? false;
        }));
    }
    catch (error) {
        thrown = error;
    }
    const released = await Promise.allSettled(retirements);
    const failures = [
        ...ownershipFailures,
        ...released.flatMap((result) => result.status === "rejected" ? [result.reason] : []),
    ];
    if (failures.length > 0)
        thrown = new AggregateError([...(thrown === undefined ? [] : [thrown]), ...failures], "ttsc: resolver background cleanup failed");
    if (Atomics.load(new Int32Array(request.cancel), 0) !== 0 &&
        thrown === undefined)
        thrown = new DOMException("ttsc: operation cancelled", "AbortError");
    if (thrown !== undefined && createdHandle !== undefined)
        proofs.delete(createdHandle);
    // The general compiler serializer intentionally does not invoke accessors.
    // DOMException exposes name/message through accessors, so transport this
    // worker-owned cancellation as explicit Error data, not an accessor marker.
    if (thrown instanceof DOMException && thrown.name === "AbortError")
        thrown = Object.assign(new Error(thrown.message), { name: "AbortError" });
    node_worker_threads_1.parentPort.postMessage({
        kind: "reply",
        id: request.id,
        ...(thrown === undefined
            ? { value }
            : {
                thrown: (0, serializeCompilerError_1.serializeCompilerError)(thrown),
                ownershipFailed: failures.length > 0,
            }),
    });
}
function commandRelay(request, command, args, options) {
    const done = new SharedArrayBuffer(4);
    const { port1, port2 } = new node_worker_threads_1.MessageChannel();
    const boundary = `${request.id}:${++nextCommand}`;
    SourceNativeRetirement_1.SourceNativeRetirement.begin(boundary);
    let certified = false;
    try {
        node_worker_threads_1.parentPort.postMessage({
            kind: "command",
            id: request.id,
            command,
            args,
            options: {
                ...options,
                ...(options.cwd instanceof URL
                    ? { cwd: (0, node_url_1.fileURLToPath)(options.cwd) }
                    : {}),
            },
            done,
            boundary,
            port: port2,
        }, [port2]);
        E2ETrace_1.E2ETrace.capabilityResolution("command-relay-queued", {
            request: request.id,
            boundary,
            taskToken: request.taskToken,
        });
        const state = new Int32Array(done);
        while (Atomics.load(state, 0) === 0)
            Atomics.wait(state, 0, 0);
        const reply = (0, node_worker_threads_1.receiveMessageOnPort)(port1);
        if (reply === undefined)
            throw new Error("ttsc: native relay did not publish its reply");
        const response = (0, decodeCapabilityCommandReply_1.decodeCapabilityCommandReply)(reply.message);
        if (response.retirement !== "joined" &&
            response.retirement !== "not-started")
            throw new Error("ttsc: native relay did not certify retirement", {
                cause: response.thrown,
            });
        SourceNativeRetirement_1.SourceNativeRetirement.settle(boundary, response.retirement);
        certified = true;
        if (response.thrown !== undefined) {
            const failure = (0, restoreCompilerError_1.restoreCompilerError)(response.thrown);
            if (failure.name !== "AbortError")
                OwnedSynchronousProcess_1.OwnedSynchronousProcess.reportFailure(failure);
            throw failure;
        }
        if (response.result === undefined)
            throw new Error("ttsc: native relay omitted its result");
        if (response.result.error !== undefined)
            response.result.error = (0, restoreCompilerError_1.restoreCompilerError)(response.result.error);
        return response.result;
    }
    catch (error) {
        // This is idempotent after a certified settlement; a broken exchange has
        // no authority to release registered source and cache inputs.
        if (!certified) {
            // Existing discovery intentionally catches incompatible runtime probes.
            // It cannot downgrade a lost native lifetime proof to a usable answer.
            OwnedSynchronousProcess_1.OwnedSynchronousProcess.reportFailure(error);
            try {
                SourceNativeRetirement_1.SourceNativeRetirement.settle(boundary, "unknown", String(error));
            }
            catch (failure) {
                OwnedSynchronousProcess_1.OwnedSynchronousProcess.reportFailure(failure);
                throw new AggregateError([error, failure], "ttsc: native retirement protection failed");
            }
        }
        throw error;
    }
    finally {
        port1.close();
        port2.close();
    }
}
function adoptEnvironment(env) {
    SidecarEnvironment_1.SidecarEnvironment.replace(process.env, env);
}
let nextCommand = 0;
//# sourceMappingURL=capabilityPluginWorker.js.map