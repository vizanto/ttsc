import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
import { spawnNative } from "../spawnNative";
/**
 * Observe emitted-source ownership around the selected external compiler. The
 * callback runs the original producer once, with file-list reporting added only
 * when its read-only option probe succeeded. Compiler status, diagnostics and
 * user-requested file-list display remain owned by that run.
 *
 * A reporting producer names, in that one run, every source of its Program
 * (`--listFiles`) and every file it wrote (`--listEmittedFiles`); its own list
 * is the selection, so no second compiler run lists it beforehand
 * (samchon/ttsc#1859). Asked, it also returns that list as the Program's files,
 * which a watch owner reads as membership. Each written JavaScript file or
 * relocated JSON project marker is owned by the one listed source whose output
 * the effective layout predicts at that name, resolved to its physical path
 * once per directory. A marker must be a regular file distinct from its source.
 * Response files and the selected executable bytes must be unchanged across the
 * run. The layout is the one read before the run; the runtime builds that
 * require provenance pin their output directory and root on the command line,
 * and an output whose name the layout cannot predict stays unowned rather than
 * guessed.
 *
 * An observed host, which cannot report, is listed and resolved before it runs
 * and inspected again after: its effective options and physical source paths
 * must hold, and when its shown roots change, the union of inspected source
 * populations must still predict a unique physical owner for each previously
 * predicted write; new sources can only introduce ambiguity. Response
 * inspection preserves native argument-frame boundaries and operand positions;
 * the producer and its probes receive the original argv. The executable's
 * change time is excluded from cross-command equality because that metadata
 * changed in real executions without changing the executable object or bytes;
 * source contents belong to the compiler's own Program. Each executable read
 * brackets its full metadata. This is an external observation, not an atomic
 * compiler-generation ledger; a concurrent change restored between observations
 * can remain invisible. Unsupported layouts and ambiguous outputs carry an
 * empty ownership list.
 *
 * A nonzero compiler status can still carry proved writes for an unchecked
 * consumer. Ownership metadata never changes that status or its diagnostics.
 * Profiling and tracing options suppress probes so their artifacts remain owned
 * by the emitting run. TSFILE rows are the selected producer's write reports,
 * not output-file byte observations. Admission assumes that producer uses the
 * supported upstream naming subset; this adapter does not certify arbitrary
 * compiler behavior.
 *
 * A foreign compiler host that cannot report its writes, a plugin library's own
 * executable built before ttsc required provenance, is observed instead: the
 * selected tsgo answers the same read-only probes, the host runs unchanged, and
 * its writes are the predicted outputs whose metadata moved across the run.
 * Requiring provenance must never reject such a host outright.
 *
 * Normally reported ownerless outputs carry their actual failed proof boundary
 * in emittedSourceProofFailures. These explanations preserve compiler streams
 * and status; they do not replace missing ownership with a successful claim.
 *
 * @evidence contracts/common.md#principled-implementation Actual TSFILE writes are matched against the supported upstream per-source extension and explicit-root layout over the sources the same run listed, with physical identities and response/executable content observations. Parsed settings exclude rediscovered showConfig.files. A reporting producer proves its emitting selection in its own run; an observed host with changed roots rechecks source selection and includes additional candidates only to reject conflicting physical owners of previously predicted writes. No emitted filename alone establishes ownership; observation gaps remain documented.
 * @evidence contracts/common.md#clear-and-simple-design One adapter owns read-only compiler probes, the single delegated emission and admission; private helpers isolate option parsing, physical observation and path prediction.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The selected executable and original arguments remain authoritative for the read-only probes and the emitting command. Unknown layouts are reported unknown instead of switching compilers, guessing same-stem ownership or consulting source maps.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain producer preservation, unknown states and the non-atomic observation limitation; the investigation record documents the supported upstream naming subset.
 * @evidence contracts/portability.md#os-neutral-implementation Native node:path and filesystem realpath/stat separate writer spelling from physical source identity. Executables receive separate argv entries through spawnNative, without a shell or OS-based case folding.
 * @evidence contracts/performance.md#efficient-algorithms A reporting producer costs one showConfig query and the emitting run; its sources are resolved only when they own a written output, with one native resolution and one listing per directory and one lstat per owning file. Source and output indexes avoid cross-product matching; changed observed roots add one native source probe and a deduplicated union of the two populations. Response inspection uses an iterative frame stack and active physical-path set. Response/executable observations read and hash complete files; showConfig text, source/output lists, signature JSON, candidate path components and byte buffers are processed at their actual sizes. No native duration or report-size ceiling follows from using one index.
 * @evidence contracts/performance.md#reuse-equivalent-work Each source observation and predicted output index is shared by all outputs in this invocation. Cross-build reuse is unavailable because arbitrary external producer and filesystem dependencies have no invalidation contract.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Response/config/source tokens and predicted owner sets live for this invocation; returned provenance/refusal records transfer to the caller. Retained bytes grow with complete reports, expanded arguments, paths and observations, while individual file reads allocate full file buffers. Probe capture cleanup is delegated and may be best effort; no timeout, output ceiling or descendant-release certification is provided here.
 */
export declare function runExternalEmitProvenance(options: {
    /** Complete original compiler argv, including project selection. */
    args: readonly string[];
    /** Selected external executable; provenance never substitutes a producer. */
    binary: string;
    /** Native working directory shared by probes and the emitting command. */
    cwd: string;
    /** Consumer and configuration roots distinct from the invocation cwd. */
    additionalProjectRoots?: readonly string[];
    /** Same child environment used by the emitting command. */
    env: NodeJS.ProcessEnv;
    /** Capture the read-only probes through pipes; see `spawnNative`. */
    pipe?: boolean;
    /**
     * Execute a read-only configuration or source-list request; defaults to
     * `spawnNative`. A supplied operation answers for the selected producer when
     * its responses cannot be arranged with a real compiler, such as shown values
     * no compiler prints. It receives the same binary, argv and options.
     */
    runProbe?: (...args: Parameters<typeof spawnNative>) => Pick<ReturnType<typeof spawnNative>, "error" | "status" | "signal" | "stdout" | "stderr">;
    /**
     * How the emitting command's writes are known. `reported` (the default) reads
     * the producer's own `TSFILE:` rows. `observed` serves a foreign compiler
     * host that cannot report them, a plugin library's own executable such as
     * typia's: `binary` and `args` then only drive the read-only probes, the
     * callback runs that host unchanged, and a write is a predicted output whose
     * metadata moved across the run.
     */
    writes?: "reported" | "observed";
    /**
     * Return a reporting producer's own source list as the result's
     * `programFiles`: the files of the Program it loaded, which a watch owner
     * reads as membership instead of listing the project again.
     */
    reportProgramFiles?: boolean;
    /**
     * Execute the single emitting command, preserving raw output and whether the
     * child exited normally rather than being killed during reporting.
     */
    run: (args: readonly string[]) => {
        /** Original process facts and diagnostics, without status reinterpretation. */
        result: TtscBuildResult;
        /** Native status was present and no terminating signal truncated reporting. */
        completedNormally: boolean;
    };
}): TtscBuildResult;
