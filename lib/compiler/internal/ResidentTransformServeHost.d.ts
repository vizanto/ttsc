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
export declare class ResidentTransformServeHost {
    private readonly child;
    private pending;
    private dead;
    constructor(props: {
        /** The plugin host executable, or a script run under Node. */
        binary: string;
        /** Working directory of the host process. */
        cwd: string;
        /** Environment of the host process, without per-invocation variables. */
        env: NodeJS.ProcessEnv;
    });
    /** Whether a generation is running. */
    get busy(): boolean;
    /** Whether the host can still answer. */
    get alive(): boolean;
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
    run(args: readonly string[], environment: Readonly<Record<string, string | null>>): Promise<ResidentTransformServeHost.IAnswer | undefined>;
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
    dispose(): void;
    /** Resolve the pending generation once both of its frames arrived. */
    private settle;
    /**
     * Keep the caller's event loop alive while a generation is pending, so an
     * awaited answer always arrives, and release it while the host is idle.
     */
    private hold;
    /** Mark the host dead, stop it and resolve its pending generation undefined. */
    private fail;
}
export declare namespace ResidentTransformServeHost {
    /**
     * What one `transform` run produced.
     *
     * @evidence contracts/common.md#principled-implementation The three fields are the parts of a finished one-shot process that the transform lane reads.
     * @evidence contracts/common.md#clear-and-simple-design A plain record crosses the worker boundary by structured clone.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No field is synthesized; each is the host's own output.
     * @evidence contracts/common.md#meaningful-documentation Members state their meaning.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation A record performs no operation.
     * @evidenceExclude contracts/performance.md#efficient-algorithms A record runs no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A record shares no work.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The caller owns the strings.
     */
    interface IAnswer {
        /** The command's exit status. */
        status: number;
        /** Standard output: a plugin's own writes, then the envelope line. */
        stdout: string;
        /** Standard error as the command wrote it. */
        stderr: string;
    }
}
