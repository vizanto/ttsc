"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CapabilityPluginResolver = void 0;
const node_crypto_1 = require("node:crypto");
const node_path_1 = __importDefault(require("node:path"));
const node_v8_1 = require("node:v8");
const node_worker_threads_1 = require("node:worker_threads");
const E2ETrace_1 = require("../internal/E2ETrace");
const OwnedNativeProcess_1 = require("../internal/OwnedNativeProcess");
const serializeCompilerError_1 = require("../internal/serializeCompilerError");
const workerModuleUrl_1 = require("../internal/workerModuleUrl");
const receiveCapabilityFailure_1 = require("./internal/receiveCapabilityFailure");
/**
 * Own asynchronous capability discovery and its opaque freshness proofs. The
 * same worker executes the existing synchronous resolver and keeps each
 * original proof closure. Its native commands are relayed to a joined process
 * supervisor, so cancellation unwinds build cleanup while the worker holds its
 * lease. A per-command port and shared wake-up cell carry replies in memory.
 *
 * @evidence contracts/common.md#principled-implementation Serial worker requests preserve the original resolver and proof objects; command containment completes before cancellation resumes their synchronous stacks.
 * @evidence contracts/common.md#clear-and-simple-design This owner controls admission, worker RPC, opaque proof handles and shutdown; the worker owns synchronous discovery and the native owner controls process trees.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No consumer inventory replaces resolver authority and no warmup, altered timeout or uncontained fallback hides a cold producer.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains proof lifetime, cancellation cleanup and the independent native process owner.
 * @evidence contracts/portability.md#os-neutral-implementation The worker requires the SDK's CommonJS source or emitted entry through a supported module URL while Node retains inherited execution options and preload hooks; cloned environments and platform helper resolution remain native inputs.
 * @evidence contracts/performance.md#efficient-algorithms One worker serves serialized requests and retains original proof closures; command output serialization scales with returned bytes and request admission grows with submitted demand.
 * @evidence contracts/performance.md#reuse-equivalent-work Worker reuse retains validated SDK caches but every resolve and currentness request still calls its original authority; proof handles never transfer freshness between generations.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Explicit release drops proof handles. Close aborts admitted work, joins command supervisors and waits for worker exit. Each reply port closes after publication.
 */
class CapabilityPluginResolver {
    worker;
    queue = Promise.resolve();
    nextId = 0;
    generation = 0;
    closed = false;
    closing;
    controllers = new Set();
    native = new Set();
    failures = [];
    exits = new Map();
    /**
     * Resolve through the SDK owner, retaining this exact answer's opaque proof.
     *
     * @evidence contracts/common.md#principled-implementation The original resolver creates the answer and closure; worker-generation-qualified handles prevent a restarted worker from reinterpreting an earlier proof number.
     * @evidence contracts/common.md#clear-and-simple-design Returned currentness and release callbacks retain one answer while the owner serializes all worker operations.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Discovery and currentness execute the existing authority instead of substituting an inventory or inferring freshness from a cache path.
     * @evidence contracts/common.md#meaningful-documentation The method describes retained opaque ownership; member types distinguish asynchronous proof queries and release.
     * @evidence contracts/portability.md#os-neutral-implementation Cloned options and environment reach the packaged Node worker; native commands use the separate platform supervisor.
     * @evidence contracts/performance.md#efficient-algorithms Resolution cost remains with the original resolver; the RPC copies returned plugin metadata and retains one closure per unreleased answer.
     * @evidence contracts/performance.md#reuse-equivalent-work Every currentness query calls the original closure in its original worker generation; release or worker loss makes that proof unusable.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Explicit release removes the worker proof, while close clears all remaining proofs after cancelling and joining admitted work.
     */
    async resolve(options, request = {}) {
        const value = (await this.request({ kind: "resolve", options }, request.signal));
        let released = false;
        return {
            status: value.status,
            plugins: value.plugins,
            // TypeScript 7.1 nightlies drop the contextual type of a defaulted
            // binding pattern (microsoft/TypeScript#64431, fix in #64671), so the
            // option type is spelled out for both compiler lines.
            isCurrent: async ({ signal } = {}) => released || this.closed
                ? false
                : (await this.request({
                    kind: "current",
                    handle: value.handle,
                    generation: value.generation,
                }, signal)),
            release: async () => {
                if (released)
                    return;
                released = true;
                if (!this.closed)
                    await this.request({
                        kind: "release",
                        handle: value.handle,
                        generation: value.generation,
                    });
            },
        };
    }
    /**
     * Execute an admitted publisher verb with the same native lifetime owner.
     *
     * @evidence contracts/common.md#principled-implementation Admission checks terminal ownership before registering a linked controller; the native owner supplies actual joined command outcomes.
     * @evidence contracts/common.md#clear-and-simple-design This method links caller cancellation and owner shutdown to one native operation and removes both links on settlement.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No synchronous fallback bypasses native containment when a publisher cannot use its resident daemon.
     * @evidence contracts/common.md#meaningful-documentation Native prose identifies publisher execution and the shared lifetime owner; option support is enforced by that native owner.
     * @evidence contracts/portability.md#os-neutral-implementation Exact argv and options reach the platform supervisor through OwnedNativeProcess rather than shell reconstruction in this method.
     * @evidence contracts/performance.md#efficient-algorithms Admission and retirement use sets with one operation entry; output costs belong to the native operation.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Publisher verbs can have effects and must execute per admitted request.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Close can abort every registered operation, waits for its real completion, and retains non-cancellation failures instead of silently certifying clean shutdown.
     */
    runCommand(command, args, options, request = {}) {
        if (this.closed)
            return Promise.reject(new Error("ttsc: capability resolver is closed"));
        const controller = new AbortController();
        this.controllers.add(controller);
        const abort = () => controller.abort(request.signal?.reason);
        request.signal?.addEventListener("abort", abort, { once: true });
        if (request.signal?.aborted)
            abort();
        const operation = OwnedNativeProcess_1.OwnedNativeProcess.run(command, args, options, controller.signal, (state) => {
            if (state === "unknown")
                this.closed = true;
        });
        this.native.add(operation);
        void operation.catch((error) => {
            if (!controller.signal.aborted || error !== controller.signal.reason)
                this.rememberFailure(error);
        });
        return operation.finally(() => {
            this.native.delete(operation);
            this.controllers.delete(controller);
            request.signal?.removeEventListener("abort", abort);
        });
    }
    /**
     * Withdraw all admission and join native owners before releasing the worker.
     *
     * @evidence contracts/common.md#principled-implementation Terminal admission is set synchronously, then cancellation unwinds request cleanup before idle worker shutdown; every worker exit is joined even after an error event.
     * @evidence contracts/common.md#clear-and-simple-design One memoized shutdown promise orders queue drain, native joining and worker exit.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts An error event is not treated as thread exit and a failed native receipt cannot become successful close.
     * @evidence contracts/common.md#meaningful-documentation Native prose states admission withdrawal and join order; retained failures become an aggregate terminal error.
     * @evidence contracts/portability.md#os-neutral-implementation AbortController and Worker exit events provide the Node lifetime boundary while platform process cleanup remains native-owned.
     * @evidence contracts/performance.md#efficient-algorithms Shutdown visits admitted controllers, outstanding native operations and created worker exits once; their actual cleanup durations remain delegated.
     * @evidence contracts/performance.md#reuse-equivalent-work Repeated close calls share the same terminal promise without reopening admission.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Queue completion and real native retirement precede worker close, and all created worker exit promises settle before the owner reports terminal success or retained failure.
     */
    close() {
        if (this.closing !== undefined)
            return this.closing;
        this.closed = true;
        for (const controller of this.controllers)
            controller.abort(new DOMException("ttsc: capability resolver closed", "AbortError"));
        this.closing = (async () => {
            await this.queue;
            await Promise.allSettled(this.native);
            const worker = this.worker;
            if (worker !== undefined) {
                worker.ref();
                try {
                    worker.postMessage({ kind: "close" });
                }
                catch (error) {
                    this.rememberFailure(error);
                    // No task remains after queue/native joining, so a failed shutdown
                    // message may terminate this idle thread without abandoning leases.
                    await worker.terminate();
                }
            }
            await Promise.all(this.exits.values());
            this.worker = undefined;
            if (this.failures.length !== 0)
                throw new AggregateError(this.failures, "ttsc: capability owner failed to retire cleanly");
        })();
        return this.closing;
    }
    request(body, signal) {
        if (this.closed)
            return Promise.reject(new Error("ttsc: capability resolver is closed"));
        const controller = new AbortController();
        this.controllers.add(controller);
        const abort = () => controller.abort(signal?.reason);
        signal?.addEventListener("abort", abort, { once: true });
        if (signal?.aborted)
            abort();
        const operation = this.queue
            .catch(() => undefined)
            .then(() => this.call(body, controller.signal));
        this.queue = operation.then(() => undefined, () => undefined);
        return operation.finally(() => {
            this.controllers.delete(controller);
            signal?.removeEventListener("abort", abort);
        });
    }
    async call(body, signal) {
        signal.throwIfAborted();
        if (this.closed)
            throw new Error("ttsc: capability resolver is closed");
        if (body.generation !== undefined &&
            (this.worker === undefined || body.generation !== this.generation))
            return body.kind === "current" ? false : undefined;
        const worker = this.worker ?? this.createWorker();
        const generation = this.generation;
        const id = ++this.nextId;
        const cancel = new SharedArrayBuffer(4);
        const taskToken = (0, node_crypto_1.randomUUID)();
        const commands = new Set();
        const nativeController = new AbortController();
        const stop = () => {
            nativeController.abort(signal.reason);
            Atomics.store(new Int32Array(cancel), 0, 1);
            Atomics.notify(new Int32Array(cancel), 0);
        };
        signal.addEventListener("abort", stop, { once: true });
        if (signal.aborted)
            stop();
        worker.ref();
        try {
            return await new Promise((resolve, reject) => {
                const clear = () => {
                    worker.off("message", message);
                    worker.off("error", failed);
                    worker.off("exit", exited);
                };
                const failed = (error) => {
                    nativeController.abort(error);
                    clear();
                    if (this.worker === worker)
                        this.worker = undefined;
                    reject(error);
                };
                const exited = (code) => failed(new Error(`ttsc: capability worker exited ${code} before replying`));
                const message = (reply) => {
                    if (reply.id !== id)
                        return;
                    if (reply.kind === "command") {
                        if (this.closed) {
                            const explicitClose = this.closing !== undefined;
                            E2ETrace_1.E2ETrace.capabilityResolution("command-admission-withdrawn", {
                                request: id,
                                taskToken,
                                boundary: reply.boundary,
                                explicitClose,
                                retirement: "not-started",
                            });
                            const rejection = Promise.resolve().then(() => publishCommandReply(reply, {
                                retirement: "not-started",
                                thrown: (0, serializeCompilerError_1.serializeCompilerError)(explicitClose
                                    ? Object.assign(new Error("ttsc: capability resolver closed before command admission"), { name: "AbortError" })
                                    : new Error("ttsc: capability resolver is closed")),
                            }));
                            commands.add(rejection);
                            void rejection.catch((error) => this.rememberFailure(error));
                            return;
                        }
                        let retirement = "not-started";
                        const operation = OwnedNativeProcess_1.OwnedNativeProcess.run(reply.command, reply.args, reply.options, nativeController.signal, (state, _reason, observation) => {
                            retirement = state;
                            if (state === "unknown")
                                this.closed = true;
                            if (process.env.TTSC_E2E_TRACE) {
                                E2ETrace_1.E2ETrace.capabilityResolution("native-command-retired", {
                                    taskToken,
                                    boundary: reply.boundary,
                                    retirement: state,
                                    ...observation,
                                });
                            }
                        }).then((result) => publishCommandReply(reply, {
                            retirement,
                            result: {
                                ...result,
                                ...(result.error === undefined
                                    ? {}
                                    : { error: (0, serializeCompilerError_1.serializeCompilerError)(result.error) }),
                            },
                        }), (error) => {
                            const cancelled = nativeController.signal.aborted &&
                                error === nativeController.signal.reason;
                            if (!cancelled)
                                this.rememberFailure(error);
                            // The worker needs a cancellation classification, while the
                            // caller's arbitrary reason stays on its original main thread.
                            publishCommandReply(reply, {
                                retirement,
                                thrown: (0, serializeCompilerError_1.serializeCompilerError)(cancelled
                                    ? Object.assign(new Error("ttsc: operation cancelled"), {
                                        name: "AbortError",
                                    })
                                    : error),
                            });
                        });
                        commands.add(operation);
                        this.native.add(operation);
                        // Keep every command in this request until its final join, including
                        // failed reply publication after native retirement.
                        void operation
                            .finally(() => this.native.delete(operation))
                            .catch(() => undefined);
                        return;
                    }
                    clear();
                    if (reply.thrown !== undefined) {
                        const error = (0, receiveCapabilityFailure_1.receiveCapabilityFailure)(reply, (failure) => this.failures.push(failure));
                        if (signal.aborted && error.name === "AbortError")
                            reject(signal.reason);
                        else if (signal.aborted)
                            reject(new AggregateError([signal.reason, error], "ttsc: cancellation cleanup failed"));
                        else
                            reject(error);
                    }
                    else if (signal.aborted) {
                        if (body.kind === "resolve") {
                            const handle = reply.value.handle;
                            try {
                                worker.postMessage({ kind: "discard", handle });
                            }
                            catch (error) {
                                this.rememberFailure(error);
                                reject(new AggregateError([signal.reason, error], "ttsc: cancelled proof retirement failed"));
                                return;
                            }
                        }
                        reject(signal.reason);
                    }
                    else
                        resolve(body.kind === "resolve"
                            ? { ...reply.value, generation }
                            : reply.value);
                };
                worker.on("message", message);
                worker.once("error", failed);
                worker.once("exit", exited);
                try {
                    worker.postMessage({
                        ...body,
                        id,
                        cancel,
                        taskToken,
                        env: { ...process.env },
                    });
                }
                catch (error) {
                    failed(error instanceof Error ? error : new Error(String(error)));
                }
            });
        }
        finally {
            signal.removeEventListener("abort", stop);
            await Promise.allSettled(commands);
            if (this.worker !== worker)
                await this.exits.get(worker);
            worker.unref();
        }
    }
    /** Keep idle worker failures observed and prevent reuse of a retired thread. */
    createWorker() {
        const worker = new node_worker_threads_1.Worker((0, workerModuleUrl_1.workerModuleUrl)(node_path_1.default.join(__dirname, "internal", `capabilityPluginWorker${node_path_1.default.extname(__filename)}`)));
        const retire = () => {
            if (this.worker === worker)
                this.worker = undefined;
        };
        worker.on("error", (error) => {
            this.failWorker(error instanceof Error ? error : new Error(String(error)));
            retire();
        });
        const exited = new Promise((resolve) => worker.once("exit", (code) => {
            if (code !== 0 || this.closing === undefined)
                this.failWorker(new Error(`ttsc: capability worker exited ${code}${this.closing === undefined ? " unexpectedly" : ""}`));
            retire();
            resolve();
        }));
        this.exits.set(worker, exited);
        worker.unref();
        ++this.generation;
        this.worker = worker;
        return worker;
    }
    /** Retain failed ownership outcomes while treating requested abort as normal. */
    rememberFailure(error) {
        if (!(error instanceof Error) || error.name !== "AbortError")
            this.failures.push(error);
    }
    /** Refuse new work after a thread fails with potentially unknown lease state. */
    failWorker(error) {
        this.rememberFailure(error);
        this.closed = true;
        for (const controller of this.controllers)
            controller.abort(error);
    }
}
exports.CapabilityPluginResolver = CapabilityPluginResolver;
function publishCommandReply(reply, value) {
    try {
        reply.port.postMessage((0, node_v8_1.serialize)(value));
    }
    finally {
        Atomics.store(new Int32Array(reply.done), 0, 1);
        Atomics.notify(new Int32Array(reply.done), 0);
        reply.port.close();
    }
}
//# sourceMappingURL=CapabilityPluginResolver.js.map