"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResidentTransformServeHost = void 0;
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = __importDefault(require("node:crypto"));
const StreamSequenceSearch_1 = require("./StreamSequenceSearch");
const ensureExecutable_1 = require("./ensureExecutable");
/**
 * Client of one resident `transform-serve` process, the resident form of a
 * plugin host's `transform` command.
 *
 * {@link run} sends one generation, the `transform` arguments and the variables
 * its invocation sets differently from the host, and resolves with what a
 * one-shot run would have produced: its status, its standard output (whatever a
 * plugin wrote there, then the envelope) and its standard error. The host
 * frames each answer with a nonce on both streams, so output a plugin writes
 * stays in place instead of breaking the protocol. One generation runs at a
 * time; {@link busy} tells a caller to answer another one elsewhere.
 *
 * A host that exits, fails a pipe or answers out of protocol is dead: its
 * pending generation resolves `undefined`, which the caller answers with a
 * one-shot run, and every later call does the same. The process and its pipes
 * keep the caller's event loop alive only while a generation is pending, and
 * the host exits when its input closes, so it ends with the process that
 * started it.
 *
 * @evidence contracts/common.md#principled-implementation Answers are matched by a per-generation nonce on both streams, so the reconstructed status, standard output and standard error are the bytes a one-shot run writes; any failure resolves undefined rather than a guessed answer.
 * @evidence contracts/common.md#clear-and-simple-design One class owns one child, its framing and its death; selecting and retiring hosts belongs to ResidentTransformServeHosts.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No answer is cached and no output is dropped: bytes before a frame belong to its generation, and an unframed stream fails the host.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the protocol, the reconstructed result, failure handling and lifetime.
 * @evidence contracts/portability.md#os-neutral-implementation The child starts from an argv array without a shell, a script binary runs under process.execPath as spawnNative runs it, and streams are decoded as UTF-8 once per generation.
 * @evidence contracts/performance.md#efficient-algorithms Each stream's chunks are kept as they arrive and searched once from where the previous chunk left off (StreamSequenceSearch), so a generation costs time linear in its output; the streams are joined and decoded once when it settles.
 * @evidence contracts/performance.md#reuse-equivalent-work The process serves every generation sent to it; reuse inside a generation belongs to the host's driver.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Buffered output is the current generation's; bytes arriving while idle are discarded. dispose closes the input and kills the child; the child and its pipes are referenced only while a generation is pending, so an idle host does not keep the process alive.
 */
class ResidentTransformServeHost {
    child;
    pending;
    dead = false;
    constructor(props) {
        const viaNode = /\.(?:[cm]?js|ts)$/i.test(props.binary);
        if (!viaNode)
            (0, ensureExecutable_1.ensureExecutable)(props.binary);
        this.child = (0, node_child_process_1.spawn)(viaNode ? process.execPath : props.binary, viaNode ? [props.binary, "transform-serve"] : ["transform-serve"], {
            cwd: props.cwd,
            env: props.env,
            stdio: ["pipe", "pipe", "pipe"],
            windowsHide: true,
        });
        for (const stream of [
            this.child.stdin,
            this.child.stdout,
            this.child.stderr,
        ]) {
            // A dead host's pipes emit EPIPE or ECONNRESET; unhandled, Node would
            // turn that into an uncaught exception in the consumer.
            stream?.on("error", () => this.fail());
        }
        this.hold(false);
        this.child.stdout?.on("data", (chunk) => {
            if (this.pending === undefined)
                return;
            this.pending.stdout.push(chunk);
            this.settle();
        });
        this.child.stderr?.on("data", (chunk) => {
            if (this.pending === undefined)
                return;
            this.pending.stderr.push(chunk);
            this.settle();
        });
        this.child.on("error", () => this.fail());
        this.child.on("exit", () => this.fail());
    }
    /** Whether a generation is running. */
    get busy() {
        return this.pending !== undefined;
    }
    /** Whether the host can still answer. */
    get alive() {
        return !this.dead;
    }
    /**
     * Run one generation. Resolves `undefined` when the host is dead or busy, or
     * dies before answering.
     *
     * @param args The `transform` command's arguments after the verb.
     * @param environment The variables this invocation sets for itself, `null`
     *   for one it leaves unset.
     * @evidence contracts/common.md#principled-implementation A fresh nonce frames this generation on both streams, so only its own reply settles it.
     * @evidence contracts/common.md#clear-and-simple-design One request line out, one settlement in.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A busy or dead host resolves undefined instead of queueing or guessing.
     * @evidence contracts/common.md#meaningful-documentation The summary and parameters state both outcomes and the inputs.
     * @evidence contracts/portability.md#os-neutral-implementation The request is one JSON line over a pipe on every platform.
     * @evidence contracts/performance.md#efficient-algorithms One JSON encoding and one pipe write per generation.
     * @evidence contracts/performance.md#reuse-equivalent-work The running host process serves this generation.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The event loop is held only until the generation settles.
     */
    run(args, environment) {
        const stdin = this.child.stdin;
        if (this.dead ||
            this.pending !== undefined ||
            stdin === null ||
            stdin.destroyed)
            return Promise.resolve(undefined);
        const nonce = node_crypto_1.default.randomUUID();
        return new Promise((resolve) => {
            this.pending = {
                stdout: new StreamSequenceSearch_1.StreamSequenceSearch([
                    Buffer.from(`{"ttscTransformServe":${JSON.stringify(nonce)},`),
                    NEWLINE,
                ]),
                stderr: new StreamSequenceSearch_1.StreamSequenceSearch([
                    Buffer.from(`ttsc-transform-serve:${nonce}\n`),
                ]),
                resolve,
            };
            this.hold(true);
            stdin.write(`${JSON.stringify({ nonce, args, environment })}\n`, (error) => {
                if (error)
                    this.fail();
            });
        });
    }
    /**
     * Close the host's input and stop it; a pending generation resolves
     * undefined.
     *
     * @evidence contracts/common.md#principled-implementation Disposal is the same transition as a failure, so a pending generation always settles.
     * @evidence contracts/common.md#clear-and-simple-design One shutdown path serves disposal and failure.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A disposed host never answers again.
     * @evidence contracts/common.md#meaningful-documentation The summary states the effect on a pending generation.
     * @evidence contracts/portability.md#os-neutral-implementation Node's kill maps to each platform's termination.
     * @evidence contracts/performance.md#efficient-algorithms Constant work.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Disposal shares no work.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The input closes, the child is signalled and buffered output is dropped.
     */
    dispose() {
        this.fail();
    }
    /** Resolve the pending generation once both of its frames arrived. */
    settle() {
        const pending = this.pending;
        if (pending === undefined)
            return;
        if (!pending.stdout.found || !pending.stderr.found)
            return;
        const [markerAt, lineEnd] = pending.stdout.positions;
        const errorEnd = pending.stderr.positions[0];
        const stdout = pending.stdout.bytes();
        let reply;
        try {
            reply = JSON.parse(stdout.subarray(markerAt, lineEnd).toString("utf8"));
        }
        catch {
            this.fail();
            return;
        }
        if (typeof reply.status !== "number" || typeof reply.stdout !== "string") {
            this.fail();
            return;
        }
        const answer = {
            status: reply.status,
            stdout: stdout.subarray(0, markerAt).toString("utf8") + reply.stdout,
            stderr: pending.stderr.bytes().subarray(0, errorEnd).toString("utf8"),
        };
        this.pending = undefined;
        this.hold(false);
        pending.resolve(answer);
    }
    /**
     * Keep the caller's event loop alive while a generation is pending, so an
     * awaited answer always arrives, and release it while the host is idle.
     */
    hold(pending) {
        for (const handle of [
            this.child,
            this.child.stdin,
            this.child.stdout,
            this.child.stderr,
        ]) {
            if (pending)
                handle?.ref?.();
            else
                handle?.unref?.();
        }
    }
    /** Mark the host dead, stop it and resolve its pending generation undefined. */
    fail() {
        if (!this.dead) {
            this.dead = true;
            try {
                this.child.stdin?.destroy();
                if (this.child.exitCode === null && this.child.signalCode === null)
                    this.child.kill();
            }
            catch {
                // The child exited between the check and the signal.
            }
        }
        const pending = this.pending;
        this.pending = undefined;
        this.hold(false);
        pending?.resolve(undefined);
    }
}
exports.ResidentTransformServeHost = ResidentTransformServeHost;
const NEWLINE = Buffer.from("\n");
//# sourceMappingURL=ResidentTransformServeHost.js.map