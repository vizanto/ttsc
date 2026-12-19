/**
 * Parse ttsx options while preserving the program's own argument boundary.
 *
 * Compiler flags before the first entry, repeated preloads and launcher-owned
 * settings are separated once through the shared flag schema. Terminal requests
 * are recognized only before the entry; unsupported watch/build requests fail
 * before a check, build or program is started. These decisions inspect the
 * supplied argv frame; this parser does not read response-file contents or
 * certify their eventual native effects. Preparation inspects response frames
 * at the selected project's actual compiler directory before requesting its
 * build.
 *
 * @param argv Command tokens as received from the launcher.
 * @returns A terminal request or the launcher's typed option record.
 * @evidence contracts/common.md#principled-implementation The shared schema owns option arity and first-positional/tail boundaries; terminal requests use that same flag resolution, with a schema-derived prefix scan only when parsing itself fails.
 * @evidence contracts/common.md#clear-and-simple-design One pure launcher option boundary owns value projection, repeatable preloads and build/watch rejection, delegating schema mechanics rather than rescanning entry extensions.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Accepted spellings follow the actual flag schema/compiler option kinds, not source extensions or consumer-specific rewrites; unsupported modes throw their supported diagnostics.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain compiler/program separation, terminal precedence and early rejection; private helper comments state why the failed-parse prefix scan exists.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation This function classifies argument tokens without resolving filesystem paths or starting processes; native representations remain with its launcher caller.
 * @evidence contracts/performance.md#efficient-algorithms Shared parsing and fixed-count terminal/watch scans advance through at most the supplied argv frame and its parsed projections. Delegated token normalization and native operand lookahead also cost time and transient space proportional to the text they inspect; repeated preloads and tail/compiler snapshots add at most O(A) argument references. The failure-only prefix scan advances by each owning option's width without reparsing program-tail tokens.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each pure option parse belongs to one invocation; it coordinates no completed or in-flight shared work and has no historical result cache.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Local arrays and the returned option record transfer to the caller; this parser owns no retained state, directory, handle or task.
 */
export declare function parseTtsxCLI(argv: readonly string[]): "help" | "version" | {
    binary: string | undefined;
    cacheDir: string | undefined;
    checkers: number | undefined;
    cwd: string | undefined;
    entry: string;
    noCache: boolean;
    noPlugins: boolean;
    passthrough: string[];
    preload: string[];
    project: string | undefined;
    singleThreaded: boolean;
    tsgoFlags: string[];
};
