import type { ITtscCompilerContext } from "../../structures/ITtscCompilerContext";
import type { TtscBuildResult } from "../../structures/internal/TtscBuildResult";
/**
 * Compile a project while capturing emitted outputs instead of placing those
 * outputs in the project tree. Compiler/plugin caches and plugin side effects
 * remain owned by their normal paths; this is not a no-filesystem-write mode.
 *
 * When no plugins are configured the native path spawns the native ttsc
 * compiler host (`cmd/ttsc api-compile`) which returns a structured JSON
 * response containing diagnostics and an output file map. When plugins are
 * present the plugin path goes through `runBuild` into a temp directory and
 * reads the files back from disk. Independent recovery checks use the same
 * private destinations, with a separate incremental-state file that is not an
 * emitted API artifact. Actual emission state remains in returned partial
 * output.
 *
 * A native response must contain a string-valued output record. Plugin output
 * storage removal is attempted before returning. If removal also fails after a
 * thrown operation failure, both are retained in an AggregateError with the
 * original cause. An unsuccessful returned build retains its diagnostics and
 * partial output in that aggregate; removal failure after success propagates
 * directly.
 *
 * @returns A map of output path → file content plus a `TtscBuildResult` with
 *   diagnostics and the exit status.
 * @evidence contracts/common.md#principled-implementation The plugin-free API host supplies a required text-output record and structured diagnostics; plugin projects use the existing build owner and read its isolated emitted files with the project's output-key convention, translating private map/state coordinates back to their original artifact locations.
 * @evidence contracts/common.md#clear-and-simple-design One router separates structured native capture from plugin-backed disk emission while project discovery, native execution and build semantics remain with their owning helpers.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Plugin discovery failure routes through the build's real diagnostic path, and an absent or malformed native output record cannot become an empty successful compile.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe both compile lanes and output-key ownership; separated return members explain diagnostics/status versus emitted content under documentation guidance.
 * @evidence contracts/performance.md#efficient-algorithms Project discovery/plugin admission and native-host source/cache construction are delegated costs of this call. The native lane captures, decodes and parses complete JSON output; the plugin lane visits E entries, sorts F paths with path-text comparison costs and reads emitted bytes once. Native I/O, compiler work, output-key text and temporary storage grow with their actual inputs; no measured lane speed ranking is claimed.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each compile observes potentially changed source and plugin effects; this API owns no proven equivalent-generation cache. The native binary builder independently reuses its valid artifact.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources Native capture cleanup is best effort in spawnNative; plugin emission owns one accepted temporary tree through finally removal, while temp acquisition has its own failure limitations. Cleanup failure propagates after success and aggregates with a thrown failure or a build outcome carrying nonzero status or error diagnostics, preserving its diagnostics and partial output rather than masking it.
 * @evidence contracts/portability.md#os-neutral-implementation Native paths use Node resolution and argument arrays; inheritedSidecarEnv owns child environment spelling and the private output owner preserves native output destinations and protocol key spelling, including literal POSIX backslashes.
 */
export declare function compileProjectInMemory(options: ITtscCompilerContext): {
    /** Emitted content under the project's native API output-key convention. */
    output: Record<string, string>;
    /** Compiler diagnostics, exit status and textual failure context. */
    result: TtscBuildResult;
};
