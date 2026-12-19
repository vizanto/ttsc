"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseTtscBuildArgs = parseTtscBuildArgs;
const getBoolean_1 = require("../../flags/getBoolean");
const getNumber_1 = require("../../flags/getNumber");
const getString_1 = require("../../flags/getString");
const parseFlags_1 = require("../../flags/parseFlags");
const assertNoSolutionBuild_1 = require("./assertNoSolutionBuild");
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
function parseTtscBuildArgs(argv) {
    const compilerProjectSelections = [];
    const result = (0, parseFlags_1.parseFlags)({
        argv,
        errorPrefix: "ttsc:",
        // A bare token is a single-file input only when it carries a TypeScript
        // source extension. Other bare tokens remain passthrough data, including
        // space-separated values (e.g. the `es2020` in `--target es2020`); this
        // predicate does not certify that a preceding flag owns each token. The
        // parser routes those tokens into `passthrough` in place, so the forwarded
        // flag/value pairs reach tsgo in their original order.
        isPositional: looksLikeInputFile,
        onConsumedFlag: (name, value, passthroughIndex) => {
            if (name === "--tsconfig" && typeof value === "string")
                compilerProjectSelections.push({ passthroughIndex, value });
        },
        subcommand: "build",
    });
    (0, assertNoSolutionBuild_1.assertNoSolutionBuild)(result, "ttsc:");
    // Defaults: `quiet` is true, `--verbose` flips it to false; `emit` is
    // `undefined` so the resolved project controls ordinary build mode.
    // `runCompatibleBuild` applies the check/fix/format no-emit decision before
    // either execution lane runs.
    const verbose = (0, getBoolean_1.getBoolean)(result, "--verbose");
    const quietFlag = (0, getBoolean_1.getBoolean)(result, "--quiet");
    const quiet = verbose === true ? false : (quietFlag ?? true);
    const explicitEmit = (0, getBoolean_1.getBoolean)(result, "--emit");
    const explicitNoEmit = (0, getBoolean_1.getBoolean)(result, "--noEmit");
    const emit = resolveExplicitEmit(explicitEmit, explicitNoEmit);
    // `isPositional: looksLikeInputFile` guarantees every `result.positional`
    // token is a TypeScript input file; forwarded flag values already live in
    // `result.passthrough` in their original order, so no reconstruction is
    // needed here.
    const files = [...result.positional];
    const passthrough = [...result.passthrough];
    return {
        binary: (0, getString_1.getString)(result, "--binary"),
        cacheDir: (0, getString_1.getString)(result, "--cache-dir"),
        checkers: (0, getNumber_1.getNumber)(result, "--checkers"),
        compilerProjectSelections,
        cwd: (0, getString_1.getString)(result, "--cwd"),
        emit,
        files,
        fix: false,
        format: false,
        outDir: (0, getString_1.getString)(result, "--outDir"),
        passthrough,
        // `false` is the build pipeline's "no plugin entry" selection, the same
        // value ttsx passes, so plugin discovery never starts (#1867).
        ...((0, getBoolean_1.getBoolean)(result, "--no-plugins") === true
            ? { plugins: false }
            : {}),
        preserveWatchOutput: (0, getBoolean_1.getBoolean)(result, "--preserveWatchOutput") === true,
        quiet,
        singleThreaded: (0, getBoolean_1.getBoolean)(result, "--singleThreaded") === true,
        tsconfig: (0, getString_1.getString)(result, "--tsconfig"),
        watch: (0, getBoolean_1.getBoolean)(result, "--watch") === true,
    };
}
/**
 * Collapse the two launcher-owned emit switches into the tri-state consumed by
 * `runBuild` and the single-file lane. A specified boolean is significant even
 * when it is `false`: `--emit=false` is analysis-only and `--noEmit=false`
 * explicitly overrides a project's `noEmit`. `--emit` retains precedence when
 * callers supply both switches.
 */
function resolveExplicitEmit(explicitEmit, explicitNoEmit) {
    if (explicitEmit !== undefined)
        return explicitEmit;
    return explicitNoEmit === undefined ? undefined : !explicitNoEmit;
}
/**
 * Report whether a bare CLI token is a TypeScript source file ttsc should
 * compile in single-file mode. Anything without a TypeScript source extension
 * remains passthrough data rather than a launcher input file; the native
 * compiler decides whether an unowned token is valid.
 */
function looksLikeInputFile(token) {
    return [".ts", ".tsx", ".mts", ".cts"].some((ext) => token.endsWith(ext));
}
//# sourceMappingURL=parseTtscBuildArgs.js.map