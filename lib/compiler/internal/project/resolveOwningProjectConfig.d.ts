import { ProjectRootFiles } from "./ProjectRootFiles";
/**
 * The project that owns `file`: the discovered `tsconfig` itself, or the
 * project it references that contains the file.
 *
 * A solution-style config (`"files": []` plus `references`) owns no files; it
 * delegates them. Vite, Nx, and many monorepo templates generate that layout,
 * and a runner that stops at the nearest config compiles the file with the
 * solution's empty options while the editor, which follows the references,
 * shows no error. This lookup selects within the declared reference graph:
 *
 * 1. A config that declares no `references` owns the file. Nothing is spawned, so
 *    an ordinary project avoids compiler expansion but still reads its config.
 * 2. Otherwise, the config owns the file when its own root files contain it.
 * 3. Otherwise, each reference in declaration order: a referenced config that
 *    contains the file owns it; one that does not is searched through its own
 *    references, depth-first. A reference names a config file or a directory
 *    holding `tsconfig.json`, and a cycle is visited once.
 * 4. When no project contains the file, the discovered config is kept, so the file
 *    takes the same out-of-`include` lane it always did.
 *
 * Containment is the compiler's own answer, not a reimplementation of
 * `include`/`exclude` matching: `--showConfig` lists the root files a config
 * expands to, and each is compared with the file by filesystem identity.
 * `references` are read from the config itself, because TypeScript never
 * inherits them through `extends`. Read/parse failures supply no reference
 * edges; failed compiler invocations or malformed output supply no positive
 * membership observation. The original discovered config is then a fallback,
 * not proof that it contains the file. Identity comparisons use observed
 * realpaths and case capabilities, retaining best-effort spelling when native
 * identity lookup is unavailable.
 *
 * Graph observations are shared only within this lookup, unless the caller
 * hands in `expansions`, which keeps each config's expanded roots for as long
 * as the caller keeps the map. Later requests can otherwise see changed
 * configs, inherited options, directory membership or compiler inputs; a config
 * pathname alone cannot establish that the expansion is still valid. A file
 * created after a kept expansion was taken is still expanded for afresh. The
 * callback observes direct config reads, not every inherited config or compiler
 * input consulted by expansion. Synchronous compiler work has no explicit
 * execution deadline in this operation.
 *
 * @param props.tsconfig - The config project discovery found for the file.
 * @param props.file - The file whose project is asked for.
 * @param props.binary - An explicit TypeScript-Go binary, when one was given.
 * @param props.env - Complete environment shared by compiler selection and
 *   root-file expansion; omission inherits the current process environment.
 * @param props.onConfig - Called with every config this reads, so a caller that
 *   fingerprints its inputs can record them.
 * @evidence contracts/common.md#principled-implementation Successful compiler showConfig supplies root membership observations, best-effort filesystem identity compares aliases, and visited identity keys terminate repeated graph states while declaration-order DFS selects the first observed containing project. Failed observations preserve the discovered fallback without certifying membership.
 * @evidence contracts/common.md#clear-and-simple-design Reference reading, compiler expansion and membership comparison have separate local responsibilities; discovery retains its original fallback when no referenced project contains the target.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Solution handling follows references and actual compiler root lists rather than guessed include patterns or named project layouts; stale cross-request answers are not preserved by compensating target checks.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state ownership order, fallback, callbacks and lookup-scoped reuse, with parameter explanations separated from acknowledgments.
 * @evidence contracts/portability.md#os-neutral-implementation Node path operations select native config spellings, actual filesystem identity compares target and roots, and ProjectRootFiles owns compiler invocation rather than applying OS-name case guesses.
 * @evidence contracts/performance.md#efficient-algorithms Each distinct observed config identity key is visited once in the DFS and receives at most one expansion plus one ctime-based retry. Decoding indexes each reported root spelling once per expansion. Exact membership costs one set lookup; an alias can require a scan with native identity queries. DFS stack depth follows the reference chain.
 * @evidence contracts/performance.md#reuse-equivalent-work The lookup reuses discovered reference edges and filesystem identity observations; visited keys prevent expansion of a repeated observed identity, while later requests rerun because paths alone cannot prove unchanged inheritance, directory membership or compiler selection, unless the caller keeps expansions for a lifetime its own builds already assume. A caller may also keep the configs that declare no reference: such an answer depends on that file alone, so it is reused only while the file's identity, size and both stamps are the ones it was read under. Best-effort identity cannot guarantee deduplication of every physical alias.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Identity maps, visited keys and root observations are lookup-local; only caller-supplied maps retain anything: root lists, one per config, and one metadata signature per config without references, for the caller's lifetime. Synchronous expansion delegates capture cleanup to ProjectRootFiles and spawnNative's finally path, whose cleanup failures are suppressed; output storage and child duration have no configured ceiling here. A nonterminating child prevents the lookup from finishing, rather than being released by this graph traversal.
 */
export declare function resolveOwningProjectConfig(props: {
    /** Absolute or invocation-relative spelling of the discovered config. */
    tsconfig: string;
    /** Native target path whose root-file membership is being resolved. */
    file: string;
    /**
     * Explicit compiler executable; otherwise resolution selects the installed
     * compiler.
     */
    binary?: string;
    /** Complete environment for compiler selection and root-file expansion. */
    env?: NodeJS.ProcessEnv;
    /** Observe each directly read config, including ones with no reference edges. */
    onConfig?: (config: string) => void;
    /**
     * Expanded root files kept across lookups, by config path, for a caller whose
     * selected builds and compiler environment already hold for the same
     * lifetime: ttsx builds each owning project once per process
     * (samchon/ttsc#1747).
     */
    expansions?: Map<string, ProjectRootFiles.IRoots>;
    /**
     * Configs found to declare no reference, by path, with the metadata they had
     * when read, kept across lookups by a caller that asks once per served
     * module. Such a config owns the file itself, and only an edit of it can
     * change that, so an unchanged one is not read and parsed again
     * (samchon/ttsc#1852). A config that declares references is always read.
     */
    unreferenced?: Map<string, string>;
}): string;
