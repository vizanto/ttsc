/**
 * Parse launcher build arguments without resolving a project or starting a
 * host.
 *
 * @evidence contracts/common.md#principled-implementation The schema parser and solution-build guard decide ownership of each flag; emit stays tri-state (absent, true, false) with `--emit` taking precedence over `--noEmit`, and forwarded flags and their values keep argv order because the parser routes non-input tokens into passthrough in place.
 * @evidence contracts/common.md#clear-and-simple-design One authored adapter returns launcher-owned values; its two local helpers only resolve emit precedence and identify source extensions.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unknown compiler flags and adjacent values remain in original order; invalid owned values use the schema errors without coercion or fake compiler execution.
 * @evidence contracts/common.md#meaningful-documentation The comment states the execution-free parser boundary; inline comments retain the default quiet, emit and positional-file decisions.
 * @evidence contracts/performance.md#efficient-algorithms Shared parsing and the solution-build guard traverse argv and parsed flag identities; name normalization, operand lookahead and validation also depend on token text lengths. Fixed option accessors add bounded field projections, and the returned file/passthrough snapshots copy at most the parsed argument references without reparsing them.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each invocation owns different argv; this parser coordinates no shared computation.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Returned options are invocation values; no retained memo, process or handle is acquired.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation Parses argv tokens only; file arguments are returned verbatim and are neither resolved nor normalized here.
 */
export declare function parseTtscBuildArgs(argv: readonly string[]): {
    binary: string | undefined;
    cacheDir: string | undefined;
    checkers: number | undefined;
    compilerProjectSelections: {
        passthroughIndex: number;
        value: string;
    }[];
    cwd: string | undefined;
    emit: boolean | undefined;
    files: string[];
    fix: boolean;
    format: boolean;
    outDir: string | undefined;
    passthrough: string[];
    plugins?: false | undefined;
    preserveWatchOutput: boolean;
    quiet: boolean;
    singleThreaded: boolean;
    tsconfig: string | undefined;
    watch: boolean;
};
