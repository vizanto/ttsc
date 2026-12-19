"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResidentTransformChannel = void 0;
const node_worker_threads_1 = require("node:worker_threads");
const runtimeExecutableIdentity_1 = require("../../internal/runtimeExecutableIdentity");
const ResidentTransformServeHosts_1 = require("./ResidentTransformServeHosts");
/**
 * The synchronous line from a transform worker to the resident hosts of the
 * thread that started it.
 *
 * The transform runs synchronously on its worker thread, and a resident host's
 * answer arrives as stream events. The worker therefore posts a call through a
 * dedicated message port and blocks on a shared flag; the calling thread
 * answers it from {@link ResidentTransformServeHosts}, posts the answer and
 * raises the flag, and the worker takes the answer with receiveMessageOnPort.
 * Hosts live on the calling thread, so every worker reaches the same host for
 * the same invocation and none ends with a worker.
 *
 * @evidence contracts/common.md#principled-implementation Node's documented synchronous receive and Atomics wait carry one call at a time; the answer is always posted before the flag is raised, and a failed host call posts undefined so the worker runs the one-shot command.
 * @evidence contracts/common.md#clear-and-simple-design open serves calls on the calling thread and call makes them on the worker; the registry decides each answer.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No global state is replaced: each request gets its own port and flag, closed when the request settles.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state why the line is synchronous and where hosts live.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation Message ports and Atomics behave the same on every platform; native work belongs to the hosts.
 * @evidence contracts/performance.md#efficient-algorithms One structured clone each way per call; the worker sleeps while it waits.
 * @evidence contracts/performance.md#reuse-equivalent-work Every worker shares the calling thread's hosts.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The port and its four-byte flag live for one request; close releases the port.
 */
var ResidentTransformChannel;
(function (ResidentTransformChannel) {
    /**
     * Serve one request's calls on the calling thread.
     *
     * @returns The worker's end, to transfer with the request, and the function
     *   that closes the line once the request settles.
     * @evidence contracts/common.md#principled-implementation Each call is answered by the registry and acknowledged by the flag even when the registry fails.
     * @evidence contracts/common.md#clear-and-simple-design One listener per request.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed call is answered undefined, never left waiting.
     * @evidence contracts/common.md#meaningful-documentation The returned members are documented.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Message ports behave the same on every platform.
     * @evidence contracts/performance.md#efficient-algorithms One listener and one clone per answer.
     * @evidence contracts/performance.md#reuse-equivalent-work Calls share this process's hosts.
     * @evidence contracts/performance.md#bound-retention-and-release-resources close removes the listener and closes both ends.
     */
    function open() {
        const { port1, port2 } = new node_worker_threads_1.MessageChannel();
        const flag = new Int32Array(new SharedArrayBuffer(4));
        port1.on("message", (call) => {
            void ResidentTransformServeHosts_1.ResidentTransformServeHosts.run(call)
                .catch(() => undefined)
                .then((answer) => {
                port1.postMessage(answer ?? null);
                Atomics.store(flag, 0, 1);
                Atomics.notify(flag, 0);
            });
        });
        return {
            end: { port: port2, flag },
            close: () => port1.close(),
        };
    }
    ResidentTransformChannel.open = open;
    /**
     * Make one call from the worker and wait for its answer, or `undefined` for
     * the one-shot command. Fingerprint the binary here so a cold read never
     * blocks the thread serving other workers.
     *
     * @evidence contracts/common.md#principled-implementation The flag is lowered before the call and the answer is read only after it is raised, so an answer belongs to its call.
     * @evidence contracts/common.md#clear-and-simple-design Post, wait and receive in one function.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A missing answer runs the one-shot command instead of guessing.
     * @evidence contracts/common.md#meaningful-documentation The summary states both outcomes.
     * @evidence contracts/portability.md#os-neutral-implementation The shared executable reader checks native file and target identity before dispatch.
     * @evidence contracts/performance.md#efficient-algorithms A digest miss streams the binary once. Only the fingerprint crosses the port alongside the request.
     * @evidence contracts/performance.md#reuse-equivalent-work The load's store can prove unchanged bytes. Unavailable identity prevents process reuse.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The answer transfers to the caller.
     */
    function call(end, request, identities) {
        const binaryIdentity = (0, runtimeExecutableIdentity_1.runtimeExecutableIdentity)(request.binary, identities);
        if (binaryIdentity === undefined)
            return undefined;
        Atomics.store(end.flag, 0, 0);
        end.port.postMessage({ ...request, binaryIdentity });
        Atomics.wait(end.flag, 0, 0);
        const received = (0, node_worker_threads_1.receiveMessageOnPort)(end.port);
        return (received?.message ??
            undefined);
    }
    ResidentTransformChannel.call = call;
})(ResidentTransformChannel || (exports.ResidentTransformChannel = ResidentTransformChannel = {}));
//# sourceMappingURL=ResidentTransformChannel.js.map