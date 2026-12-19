import type { CompilerTarget } from "../../../plugin/internal/source/CompilerTarget";
import type { ITtscCompilerTransformation } from "../../../structures/ITtscCompilerTransformation";
import type { RuntimeInputContents } from "./RuntimeInputContents";
/**
 * Turn what the upstream compiler says about one project into the filesystem
 * questions a later run must see answered the same way before reusing that
 * project's emit.
 *
 * A project without native plugins is compiled by the user's installed `tsc`,
 * which keeps no record of its reads. It does report them on request: with
 * `--listFiles` it names every file of the Program, and with
 * `--traceResolution` every resolution candidate it found or did not find,
 * every directory it skipped as missing, every `package.json` it found and
 * every physical path it resolved. Recording those answers from the emitting
 * run itself lets every later run prove the project by metadata alone, without
 * starting the compiler (samchon/ttsc#1852), and costs no second compiler run
 * (samchon/ttsc#1859). The compiler's own words are recorded; no resolution
 * rule is reproduced here.
 *
 * Four questions the trace does not print are answered from the project's own
 * declarations, each conservatively:
 *
 * - Root membership: the compiler expands `include` by listing directories. The
 *   listing of every directory below each include base is recorded, so any
 *   entry added or removed there is a changed answer. A listing is taken after
 *   the compile, so a directory whose entries moved after the clock reference
 *   minted before the compile leaves nothing recorded: its listing may hold an
 *   entry that compile never read. Descent skips only what the compiler's
 *   matcher never enters below a wildcard: hidden and package directories,
 *   unless a later literal of an include names one, and directories a literal
 *   `exclude` names.
 * - Module format: the nearest `package.json` of every file decides it, so each
 *   ancestor `package.json`, present or absent, is recorded. Beside the whole
 *   text of each manifest read as package metadata, the members the compiler
 *   reads are hashed (`packageManifestProjection`), so an edit to any other
 *   member, such as `scripts`, is not a changed answer. A `package.json` the
 *   Program itself lists, imported as a JSON module, is checked and emitted
 *   whole, so it gets no projection and any edit to it is a changed answer.
 * - Automatic type inclusion: when `types` holds `"*"`, the compiler lists each
 *   type root, the declared `typeRoots` or else every ancestor
 *   `node_modules/@types`, and reads the manifest of each package there, so
 *   those listings and manifests, or their absence, are recorded. Any other
 *   `types` value names its packages, whose resolution the trace reports.
 * - Project references: a single-project compile (`-p`, never `--build`) does not
 *   build referenced projects, but reads their configs and file membership to
 *   map project-reference redirects. Every transitive referenced config chain,
 *   explicit `files` entry, and `include` directory listing is recorded, and
 *   absent targets record their missing predicate; an incomplete referenced
 *   chain returns undefined so caching stays conservative.
 *
 * @evidence contracts/common.md#principled-implementation The population is the compiler's own reported membership and resolution answers, plus listings that over-approximate its unreported directory reads; an over-approximated answer can only cost reuse, never admit a changed input.
 * @evidence contracts/common.md#clear-and-simple-design One function turns one query's output into the observation shape the native producer reports, so both lanes are replayed by the same proof.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No module resolution, glob matching or option evaluation is reimplemented: candidates come from the trace, directory listings are recorded whole, and a descent is skipped only where the compiler's matcher provably never enters.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state what the compiler reports, what it does not, how each gap is covered, and why recording replaces the per-run query.
 * @evidence contracts/portability.md#os-neutral-implementation Reported paths are resolved to native spellings with path.resolve; directory kinds follow links as the compiler's enumeration does, and names are compared as returned.
 * @evidence contracts/performance.md#efficient-algorithms One pass over the query output; one listing per directory below the include bases; one content witness per read file through the shared session, which reuses rows of unchanged files.
 * @evidence contracts/performance.md#reuse-equivalent-work The returned population is stored with the emit and replayed by every later run in place of a compiler query.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The population grows with the Program's files, probes and include directories and transfers to the caller; no handle is retained.
 */
export declare namespace CompilerTraceObservations {
    /**
     * The observations of one project, keyed by absolute native path, or
     * undefined when the output does not have the expected shape.
     *
     * @param props.output Standard output of the emitting `tsc -p <config>
     *   --listFiles --traceResolution` run with the build's own arguments.
     * @param props.configPaths The project's config chain, base configs first.
     * @param props.configInputs Further files the config chain read.
     * @param props.compilerArgs The build's compiler arguments; restating the
     *   type options leaves the population unrecorded.
     * @param props.contents The content session hashing files as compiler text.
     * @param props.manifests Receives, by path, the projection of each
     *   `package.json` read as package metadata and not listed in the Program,
     *   taken from the bytes its recorded hash names.
     * @param props.manifestLine The line of the pinned compiler whose decoder
     *   read those manifests; without it no projection is taken, since only a
     *   pinned decoder's members are known.
     * @evidence contracts/common.md#principled-implementation Every recorded predicate is one the compiler answered or a whole listing of a directory it could have read; files the Program read carry their compiler-text hash and physical path.
     * @evidence contracts/common.md#clear-and-simple-design Parsing, listing and hashing are local steps of one projection whose result the replay consumes unchanged.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts An empty file list, an unreadable listed file or an unrecognized output shape returns undefined, so the caller keeps its slower proof instead of storing a partial one.
     * @evidence contracts/common.md#meaningful-documentation Parameters state the expected query and the role of each input.
     * @evidence contracts/portability.md#os-neutral-implementation Compiler paths are converted with path.resolve; listings use native readdir and following stat.
     * @evidence contracts/performance.md#efficient-algorithms Linear in output lines, include directories and read files.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The projection itself shares nothing; its result is what later runs reuse.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Call-local maps; the returned record transfers to the caller.
     */
    function observe(props: {
        output: string;
        configPaths: readonly string[];
        configInputs: readonly string[];
        compilerArgs: readonly string[];
        contents: RuntimeInputContents.Session;
        manifests?: Record<string, string>;
        manifestLine?: CompilerTarget.Line;
    }): Record<string, ITtscCompilerTransformation.IInputObservation> | undefined;
    /**
     * {@link observe} in bounded steps: it yields after every batch of 256
     * witnessed files, so a launcher that records a build while its program runs
     * can stop between batches when the program ends (samchon/ttsc#1859).
     *
     * @evidence contracts/common.md#principled-implementation The same projection as observe; batching changes when the work happens, not what is recorded.
     * @evidence contracts/common.md#clear-and-simple-design observe drains this generator, so one body serves both.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A step never records a partial population; the result exists only at the end.
     * @evidence contracts/common.md#meaningful-documentation The prose states the batch size and why it exists.
     * @evidence contracts/portability.md#os-neutral-implementation As observe.
     * @evidence contracts/performance.md#efficient-algorithms As observe, with one yield per batch.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work As observe.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The generator holds the parsed population until it completes or is dropped.
     */
    function observeSteps(props: {
        output: string;
        configPaths: readonly string[];
        configInputs: readonly string[];
        compilerArgs: readonly string[];
        contents: RuntimeInputContents.Session;
        /**
         * Receives, by path, the projection of each `package.json` read as package
         * metadata and not listed in the Program, taken from the bytes its recorded
         * hash names (`packageManifestProjection`) under {@link manifestLine}.
         */
        manifests?: Record<string, string>;
        /**
         * The line of the pinned compiler that read the manifests, without which
         * none is projected.
         */
        manifestLine?: CompilerTarget.Line;
    }): Generator<void, Record<string, ITtscCompilerTransformation.IInputObservation> | undefined>;
    /**
     * `output` without the lines `--traceResolution` added to it.
     *
     * The runtime asks the emitting run for its trace instead of starting the
     * compiler a second time (samchon/ttsc#1859), so the trace must leave the
     * build's report again: a failed check shows its diagnostics, not thousands
     * of resolution steps. A line is a trace line when it is one of the module
     * and type-reference resolution messages the upstream resolver writes to its
     * tracer (`internal/module/resolver.go`), with every argument in place. A
     * diagnostic carries a file position or an `error TS` prefix, and a listed
     * file is a bare path, so neither can match a whole message.
     *
     * @param output Standard output of a run that traced its resolution.
     * @returns The output with every trace line removed, line breaks preserved.
     * @evidence contracts/common.md#principled-implementation The vocabulary is the upstream resolver's own trace messages, matched as whole lines with their argument slots, so no diagnostic or listing line is mistaken for one.
     * @evidence contracts/common.md#clear-and-simple-design The owner of the trace's grammar also removes it, beside the parser that reads it.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unknown lines are kept: a message outside the vocabulary stays visible rather than being guessed away.
     * @evidence contracts/common.md#meaningful-documentation The prose states why the trace is removed, the vocabulary's source and why diagnostics cannot match.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Text processing over compiler output touches no native boundary.
     * @evidence contracts/performance.md#efficient-algorithms One pass over the lines with one combined pattern test per line.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A pure projection of its argument.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The returned text is the caller's; the compiled pattern is module-owned.
     */
    function withoutTrace(output: string): string;
}
