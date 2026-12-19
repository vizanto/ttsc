import { type SpawnSyncReturns } from "node:child_process";
/**
 * Spawn a native binary (or a Node.js script when the path has a JS/TS
 * extension) and return its result with decoded or raw-buffer output streams.
 *
 * Streams go to private files and are materialized after exit, avoiding the
 * piped maxBuffer ceiling while retaining filesystem and runtime allocation
 * limits. Filesystem read failures propagate after capture cleanup. A caller
 * whose command starts no process of its own may capture through pipes without
 * a buffer ceiling instead, which is much cheaper for a command that writes its
 * report one line per system call; a pipe that cannot be created falls back to
 * the files.
 *
 * File placement excludes the working directory and any additional project
 * roots. A projectless child uses the system temp marker checks without
 * treating its private working directory as a project.
 *
 * When `options.encoding` is omitted it defaults to `"utf8"`. Pass `"buffer"`
 * when the caller needs raw bytes.
 *
 * @evidence contracts/common.md#principled-implementation Executable plus argv are passed directly to Node spawning; script candidates instead pass their path to process.execPath, and file-backed or unbounded piped output reconstructs the normal stdout/stderr/output result fields. Pipes are used only when the caller states the command starts no descendant that could hold them open.
 * @evidence contracts/common.md#clear-and-simple-design This operation owns synchronous execution and capture lifetime; permission preparation, low-descriptor recovery and byte decoding remain explicit delegated boundaries.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No shell parses argv or foreign process API is replaced. Descriptor recovery is selected by the real resource-exhaustion contract in spawnSyncResilient rather than a fixture outcome.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain executable routing, capture limits, read errors and encoding ownership following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Node receives native executable and argument arrays, Windows hiding is an explicit process option, and POSIX permission preparation remains in ensureExecutable rather than shell-specific commands.
 * @evidence contracts/performance.md#efficient-algorithms Argument-reference copying costs O(A); native argv/environment launch work, permission checks, capture acquisition and any broker retry/report costs are delegated but remain part of this call. Reads/decoding allocate complete output proportional to B child bytes. Each stream is read once after synchronous completion; neither output size nor child duration is capped here.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A child execution may have effects and depend on arbitrary filesystem state; this wrapper has no equivalence or invalidation contract permitting reuse of a previous process result.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources An acquired capture reaches finally on spawn, recovery and read failures; acquisition has its own rollback attempts. Disposal attempts closure/removal with suppressed failures, so native release is not certified. Materialized output transfers to the caller, and capture/returned bytes grow without a configured ceiling; no timeout or descendant-join policy is supplied here.
 */
export declare function spawnNative(binary: string, args: readonly string[], options: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    encoding?: BufferEncoding | "buffer";
    /** Selected configuration roots distinct from the child cwd. */
    additionalProjectRoots?: readonly string[];
    /** The child reads no project and runs in a private working directory. */
    projectless?: boolean;
    /**
     * Capture through pipes instead of files. Only for a command that starts no
     * process of its own, such as the upstream compiler: a descendant that
     * inherits a pipe keeps the call waiting until it exits.
     */
    pipe?: boolean;
    reportWithdrawnDiagnostics?: boolean;
}): SpawnSyncReturns<string | Buffer> & {
    withdrawn?: string;
};
