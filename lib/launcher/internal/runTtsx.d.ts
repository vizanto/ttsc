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
export declare function runTtsx(argv?: readonly string[]): Promise<number>;
