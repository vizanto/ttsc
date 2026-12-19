/**
 * Reject source-build input conflicts at their existing admission points.
 * Existing readers/builders still acquire module information and materialize
 * sources; these operations establish admission of the inputs they receive.
 *
 * @evidence contracts/common.md#principled-implementation The real builder uses package, cache-containment and managed-replacement checks at their existing acquisition boundaries.
 * @evidence contracts/common.md#clear-and-simple-design One source admission concern groups rejection policy without a toolchain or build executor.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Admission does not replace native acquisition, certify a supplied proof or fabricate compiled output.
 * @evidence contracts/common.md#meaningful-documentation Native prose separates supplied/read inputs from source materialization and compilation.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The namespace groups members; members own native path/file decisions.
 * @evidenceExclude contracts/performance.md#efficient-algorithms Members own their processing decisions rather than this grouping.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This grouping owns no shared build/evaluation cache.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The namespace owns no registry, open handle or retained task.
 */
export declare namespace SourcePluginAdmission {
    /**
     * Refuse a contributor whose source root has its own go.mod. The observation
     * is existence only, as in the original merge loop; copying and compilation
     * remain later builder operations.
     *
     * @evidence contracts/common.md#principled-implementation Native existence at the exact contributor-root go.mod rejects module ownership before that contributor is copied into the host module.
     * @evidence contracts/common.md#clear-and-simple-design One observed package-admission guard retains the original named diagnostic.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No compiler, toolchain probe or supplied success marker replaces the actual existence observation.
     * @evidence contracts/common.md#meaningful-documentation Native prose states existence-only observation and separates later copying/building.
     * @evidence contracts/portability.md#os-neutral-implementation node:path joins the native root and basename; node:fs observes native existence without separator or case assumptions.
     * @evidenceExclude contracts/performance.md#efficient-algorithms This single native metadata admission owns no population-processing algorithm; native lookup work is delegated to fs.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Current native existence is required and is not cached by this guard.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The existence query opens no caller-owned handle and retains no source population.
     */
    function requireContributorPackage(pluginName: string, contributor: {
        readonly name: string;
        readonly source: string;
    }): void;
    /**
     * Refuse caches among source directories included by the key's path policy.
     * Excluded directories such as node_modules retain that policy's meaning;
     * this lexical containment is not proof of physical alias identity.
     *
     * @evidence contracts/common.md#principled-implementation Each cache/source pair uses the same directory-kind pluginSourceCovers policy as source inclusion, rejecting a cache that would mutate its keyed source.
     * @evidence contracts/common.md#clear-and-simple-design One guard owns pair ordering and the diagnostic naming the conflicting cache/source.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No key or compiler output is assumed valid merely because a path passes lexical containment.
     * @evidence contracts/common.md#meaningful-documentation Native prose states source inclusion, excluded-directory behavior and the physical-identity limitation.
     * @evidence contracts/portability.md#os-neutral-implementation Native path.resolve and pluginSourceCovers preserve the current native path grammar without universal case folding.
     * @evidence contracts/performance.md#efficient-algorithms Up to C times S pair checks delegate path-relative/component scans; an admitted population performs all pairs and the first conflict throws, without filesystem enumeration.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Current supplied roots are checked directly; this guard does not cache source keys or compiled results.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Pair traversal retains no root history or native handle; diagnostic/result lifetime belongs to the caller.
     */
    function requireCachesOutsideSources(caches: readonly string[], sources: readonly string[]): void;
    /**
     * Identify compiler/shim module names whose replacement ttsc owns. This is
     * module-name policy, not a lookup of a physical Go module.
     *
     * @evidence contracts/common.md#principled-implementation Exact ttsc and compiler roots of both targets and every shim namespace are the managed-module discriminants.
     * @evidence contracts/common.md#clear-and-simple-design Both replacement rejection and workspace filtering use this same predicate.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Module-name policy does not fabricate filesystem module identity or compiled provenance.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes module-name classification from physical lookup.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Go module identifiers are supplied strings, not native filesystem paths.
     * @evidenceExclude contracts/performance.md#efficient-algorithms Exact/prefix string comparisons own no population-processing strategy.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Current module text is classified without retained lookup results.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources No native handle, module registry or task is acquired or retained.
     */
    function isManagedModule(modulePath: string): boolean;
    /** The Go module of the TypeScript 7.0 compiler. */
    const COMPILER_MODULE_7_0 = "github.com/microsoft/typescript-go";
    /** The Go module of the TypeScript 7.1 compiler. */
    const COMPILER_MODULE_7_1 = "github.com/microsoft/TypeScript/tsc";
    /** The variable naming the source of the project's own compiler. */
    const COMPILER_SOURCE_ENV = "TTSC_TSGO_SOURCE";
    /**
     * Refuse a project compiler source that is not the compiler module of the
     * line being built. `declared` is the module path Go read from the
     * directory's `go.mod`, or null when it has none; the bridges and shims of
     * the line compile against `expected` and nothing else.
     *
     * @evidence contracts/common.md#principled-implementation A Go workspace replacement takes effect only for the module path it names, so a directory declaring any other path would leave the pinned compiler in the build; equality with the line's compiler module is the whole premise.
     * @evidence contracts/common.md#clear-and-simple-design Admission policy stays with the other source admissions; the caller supplies the module path Go read, so this function parses nothing.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The two compiler module paths are the supported compiler targets' own Go module paths, not a consumer or fixture; a mismatch is refused rather than built against the pin.
     * @evidence contracts/common.md#meaningful-documentation States what declared and expected are, the null case and what the refusal protects.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Compares supplied Go module identifiers and formats a supplied path string; it touches no filesystem or process.
     * @evidenceExclude contracts/performance.md#efficient-algorithms One string comparison owns no population-processing strategy.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Coordinates no work across requests.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Retains no state, handle or task.
     */
    function requireCompilerSource(directory: string, declared: string | null, expected: string, line: string): void;
    /** The module-path prefix of the TypeScript 7.1 target's bridges. */
    const BRIDGE_MODULE_PREFIX = "github.com/microsoft/TypeScript/tsc/shim/";
    /**
     * Identify a ttsc-owned shim module of any compiler target: a 7.0 shim or a
     * 7.1 facade, both `github.com/microsoft/typescript-go/shim/*`, or a 7.1
     * bridge. This is module-name policy, not a lookup of a physical Go module.
     *
     * @evidence contracts/common.md#principled-implementation Both shim namespaces are ttsc-owned module names; a prefix test classifies each.
     * @evidence contracts/common.md#clear-and-simple-design isManagedModule and workspace writing share this predicate.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Module-name policy does not fabricate filesystem module identity.
     * @evidence contracts/common.md#meaningful-documentation Native prose names the three shim kinds.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Go module identifiers are supplied strings, not native filesystem paths.
     * @evidenceExclude contracts/performance.md#efficient-algorithms Two prefix comparisons own no population-processing strategy.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Current module text is classified without retained lookup results.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources No native handle, module registry or task is acquired or retained.
     */
    function isManagedShimModule(modulePath: string): boolean;
    /**
     * Reject managed or overlay module replacements observed in source go.mod.
     * The caller retains its ttsc-root exemption and acquires overlay names only
     * after finding source replacements, preserving reader effect ordering.
     *
     * @evidence contracts/common.md#principled-implementation The first source replacement matching managed-name policy or the acquired overlay set produces the original rejection diagnostic.
     * @evidence contracts/common.md#clear-and-simple-design This operation consumes observed module names while the real reader remains with the builder.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Supplied replacement records do not certify their native acquisition or replace a Go compiler.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the caller's root exemption and acquisition-order responsibility.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Supplied Go module identifiers are compared without filesystem paths or native process calls.
     * @evidence contracts/performance.md#efficient-algorithms One ordered pass over R replacement records delegates string classification and Set membership, throwing at the first forbidden record without copying the population.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This decision consumes current supplied observations and retains no cross-build cache.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources This guard retains no replacement history, native handle or task.
     */
    function requireSourceReplacements(replacements: readonly {
        readonly modulePath: string;
    }[], overlayModules: ReadonlySet<string>, pluginName: string): void;
}
