/**
 * Give a hook-served CommonJS module its own source-aware require function.
 *
 * Node's module-local require binding is writable. Adapting that binding keeps
 * the shared module cache and callable loader while leaving Node's resolver and
 * global extension registry untouched. Source maps account for the inserted
 * first-line columns; directive and hashbang semantics remain those of the
 * body.
 *
 * @evidence contracts/common.md#principled-implementation The public load boundary supplies CommonJS source and its wrapper binding; an owned function delegates loading to createRequire's shared native cache. Acorn identifies real directives and comments before inserting bootstrap syntax.
 * @evidence contracts/common.md#clear-and-simple-design One namespace owns the source bootstrap and the function it installs; the runtime installer supplies its existing source-resolution policy.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Only the served module's local binding changes. No foreign resolver, module cache entry or global extension handler is replaced.
 * @evidence contracts/common.md#meaningful-documentation Native prose describes binding ownership, public loader delegation and source-location preservation; members distinguish installation policy from per-module adaptation.
 * @evidence contracts/portability.md#os-neutral-implementation createRequire consumes the native module filename and pathToFileURL encodes map source identity; filesystem case decisions stay with the supplied runtime resolver.
 *
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace groups operations; source and function construction describe their processing costs below.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Runtime and Node cache owners decide evaluation reuse; the namespace does not cache transformed bodies.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Operations own their retained callback and per-module function lifetimes.
 */
export declare namespace CommonJsRuntimeSource {
    /**
     * Install the runtime's resolution policy before loading user modules. The
     * capability owner also selects whether direct module API consumers need an
     * owned createRequire view; native hook-complete runtimes keep Node's API.
     *
     * @evidence contracts/common.md#principled-implementation The callback receives Node's original resolver and actual module filename, keeping successful native resolutions authoritative. The supplied actual hook capability selects the owned API view, rather than an OS or version-name exception.
     * @evidence contracts/common.md#clear-and-simple-design Installation stores one policy; per-module factories do not duplicate runtime project or descriptor-observation logic.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The callback is owned state and does not replace any Node method.
     * @evidence contracts/common.md#meaningful-documentation The native purpose states the ordering prerequisite and policy owner.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Storing the supplied callback accesses no filesystem, process or path representation; the resolver and per-module factory own those boundaries.
     * @evidenceExclude contracts/performance.md#efficient-algorithms Assigning a callback selects no input-processing algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Policy installation does not authorize sharing a compiled result.
     * @evidence contracts/performance.md#bound-retention-and-release-resources This helper instance retains one replaceable policy; its installation-owned global symbol slot retains the factory even if its CommonJS cache entry is removed. No per-request history or native handle is added.
     */
    function configure(policy: Resolver, adaptModuleApi?: boolean): void;
    /**
     * A private public-hook URL serves an owned view of Node's module API on
     * runtimes whose native createRequire.resolve does not consult hooks. The
     * view delegates construction and every unrelated member to Node. Its
     * createRequire returns the same source-aware callable used by served
     * CommonJS modules; Node's original exports and module cache are untouched.
     *
     * @evidence contracts/common.md#principled-implementation The load hook supplies this module body and bypasses only its own native import. A process-owned symbol supplies the shared facade without assigning a foreign property.
     * @evidence contracts/common.md#clear-and-simple-design CommonJS and ESM module API consumers share one facade and one require construction policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The facade is an owned callable view, not a replacement of Node's builtin exports or private resolver.
     * @evidence contracts/common.md#meaningful-documentation The native comment states its private URL, delegation and unchanged native ownership.
     * @evidence contracts/portability.md#os-neutral-implementation Public createRequire validates native paths and file URLs before the adapter converts the accepted anchor.
     * @evidence contracts/performance.md#efficient-algorithms The fixed module body retains no source population and the process owns one facade.
     * @evidence contracts/performance.md#reuse-equivalent-work One facade preserves identity across served consumers; Node continues to own evaluated-module reuse.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The installed runtime retains one facade and symbol slot, with no per-request history or native handles.
     */
    function moduleSource(): {
        url: string;
        source: string;
    };
    /**
     * Construct an owned require sharing the original live extension registry.
     *
     * Node's loader and every native require share this registration object.
     * Copying it hides later registrations, replacements and deletions from one
     * side; source-extension advertisement belongs to runtime installation.
     *
     * @evidence contracts/common.md#principled-implementation createRequire loads through Node's shared CommonJS cache; copied public properties preserve cache/main access, and the original registry reference preserves the public extension-registration contract across later edits. Missing original metadata falls back to the native registry.
     * @evidence contracts/common.md#clear-and-simple-design The callable and resolve member share one filename anchor; source recovery remains in the configured policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Construction assigns only the owned function's properties, adds no extension capability and replaces no foreign handler or private loader slot. Runtime installation separately advertises its supported CommonJS source extensions.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains why live registry identity is required and assigns advertisement to the installation owner.
     * @evidence contracts/portability.md#os-neutral-implementation The public createRequire API takes the native filename; no OS-name or path-string case heuristic is introduced.
     * @evidence contracts/performance.md#efficient-algorithms Construction copies P public require properties and creates a native filename-anchored require without traversing or allocating another extension registry. Calls delegate native resolution, module evaluation/cache work or the configured resolver; their cost is not bounded by property count.
     * @evidence contracts/performance.md#reuse-equivalent-work Callable loading delegates to Node's CommonJS cache; the configured resolve policy remains a distinct per-call operation, not a cached result of constructing the function.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The evaluated module owns the returned function and captured filename/native require. Cache, main and extension-registry references share Node or original-require state; the factory adds no registry copy, historical module collection or native handle.
     */
    function create(original: NodeJS.Require, filename: string): NodeJS.Require;
    /**
     * Insert the local bootstrap without changing lines or directive semantics. A
     * module that declares its own top-level require function keeps that binding.
     * Flat and embedded indexed JSON maps preserve their source coordinates.
     * Base64/charset and percent-encoded inline payloads are decoded; unusable
     * payloads, inspected map shapes or first-column encodings fall back to an
     * identity map. This is not validation of every source-map field, and
     * optional metadata failures do not become executable-syntax failures.
     *
     * @evidence contracts/common.md#principled-implementation Acorn's CommonJS grammar identifies directive prologues, hoisted require declarations and actual trailing source-map comments. Flat mappings or indexed section offsets shift generated columns on exactly the insertion line, preserving original locations. Optional malformed or externally indexed maps do not become executable-syntax failures.
     * @evidence contracts/common.md#clear-and-simple-design Source adaptation constructs one prefix and one corresponding map adjustment; evaluation stays with Node rather than a second interpreter.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The bootstrap reads an installation-owned symbol factory through the public VM context API, independently of mutable require.cache entries and user wrapper declarations. User-owned hoisted require functions are left intact.
     * @evidence contracts/common.md#meaningful-documentation Native prose states line/directive preservation and the user-owned binding exception.
     * @evidence contracts/portability.md#os-neutral-implementation JSON quotes the installation key and actual native filename; the filename becomes a file URL only for source-map identity, preserving native and protocol spelling separately.
     * @evidence contracts/performance.md#efficient-algorithms Parsing, comments, source copying and construction scale with B source bytes and M decoded JSON/map text and sections. Recursive indexed-map processing uses nesting-dependent stack without a configured depth cap; a fallback first line adds C exact-column segments. Returned source contains encoded map bytes as well as the body.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Node's evaluation owner calls this operation once for each loaded body; this function retains no mutable-source cache.
     * @evidence contracts/performance.md#bound-retention-and-release-resources AST, comments and map data end with this call, scaling with source and map bytes; the returned body belongs to the loader. The installation owns one process-lifetime factory slot per helper location, replaced by configure without retaining body history.
     */
    function prepare(source: string, filename: string, compilerEmitted?: boolean): string;
}
type Resolver = (native: NodeJS.RequireResolve, specifier: string, options: {
    paths?: string[];
} | undefined, filename: string) => string;
export {};
