import { PluginContentIdentities } from "./PluginContentIdentities";
/**
 * Share generated Go workspace policy between package selection and building.
 *
 * Package selection must use the builder's overlays, generated workspace and
 * selected tool rather than an ancestor go.work found in a source directory. A
 * load shares early replacement watch, package and build manifest records under
 * its pinned tool and effective environment; identical current bytes in
 * independently proven scratch inputs share their Go parse. A moved native tool
 * clears that reader's syntax memo, and a toolchain retry starts a new reader
 * scope. Each caller has a diagnostic view over the shared native reader state;
 * one plugin cannot inherit another plugin's failure label (#1720). Go supplies
 * the workspace's required Go and toolchain directives. These reads preserve
 * the existing installation/version and sequential-stability limits.
 *
 * @evidence contracts/common.md#principled-implementation Shared manifest acquisition, managed replacement admission, overlay filtering and Go-owned workspace version selection keep metadata and compilation under the same workspace policy; callers own source materialization and effective environment.
 * @evidence contracts/common.md#clear-and-simple-design One namespace owns the generated workspace and its module reader, overlay discovery and Go launch diagnostics; no second manifest parser or build-tag interpreter is introduced.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Actual Go mod edit and work use commands interpret manifests; selected tool errors propagate and no static workspace version replaces Go's decision.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains shared policy and caller ownership; private helpers remain part of this operation's review surface.
 * @evidence contracts/portability.md#os-neutral-implementation Native fs/path operations preserve path spelling and formatGoWorkPath owns Go syntax quoting; subprocesses use the existing native wrapper owner with hidden windows.
 * @evidence contracts/performance.md#efficient-algorithms Workspace construction scans module and replacement populations; each reader reads current manifest bytes and memoizes equivalent Go syntax within its pinned native tool/load. Overlay discovery recursively scans admitted directories and sorts paths; native Go output and JSON parsing scale with complete bytes.
 * @evidence contracts/performance.md#reuse-equivalent-work Metadata and materialized builds share Go parsing only for identical current manifest bytes under the same pinned tool/effective environment. Independent materialization/content proof remains with each caller; tool movement clears syntax reuse and retries start another scope.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Readers retain module records only for their enclosing load or materialized build; command capture cleanup belongs to spawnGoTool and scratch lifetime belongs to the caller. Native commands can mutate Go-owned state and their selected-child completion does not prove arbitrary descendants retired.
 */
export declare namespace SourcePluginWorkspace {
    /**
     * Materialize one admitted source root under the native build copy policy.
     *
     * Copied directories and regular files are made owner-writable (`0o700` on
     * directories, `0o200` on files) so read-only source trees such as Nix stores
     * or read-only `node_modules` can receive generated files and be removed
     * cleanly in scratch cleanup without altering keyed file bytes. A linked
     * source root, such as a package directory Node reaches under
     * `--preserve-symlinks` or a symlinked replacement, is copied as the
     * directory it names, with its physical target checked before and after. A
     * contributing POSIX descendant with a non-UTF-8 name is refused before
     * looking it up.
     *
     * @evidence contracts/common.md#principled-implementation The shared source-entry predicate keeps native build and metadata copies under the keyed source policy, and making the scratch copy owner-writable via lstat/chmod ensures read-only sources remain modifiable and removable without changing content digests; callers own root admission and any later digest proof.
     * @evidence contracts/common.md#clear-and-simple-design One recursive copy owner serves source modules, overlays, external replacements, contributors and metadata contexts.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No constraint interpretation or filename exception narrows the admitted copy, and permission restoration runs best-effort if copying fails so it never replaces the copy error.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes copying and owner-writable scratch permissions from later input-stability proof.
     * @evidence contracts/portability.md#os-neutral-implementation The root link can retain a usable lexical path when its POSIX target has no UTF-8 spelling. POSIX names are validated as bytes before copying uses string paths. The copy verifies the byte-level root target before and after traversal. The shared predicate excludes observed non-root links, and lstat-guarded chmod adjusts owner write bits without following symlinks.
     * @evidence contracts/performance.md#efficient-algorithms Traverses admitted entries, copies their complete bytes, then walks copied entries once to add missing owner write bits; each copy entry checks cancellation and the shared naming/kind policy.
     * @evidence contracts/performance.md#reuse-equivalent-work The caller owns and reuses the resulting scratch; no historical copy cache is retained.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Synchronous copy and chmod retain no handle after returning; partial scratch cleanup remains with the enclosing metadata/build owner.
     */
    export function materialize(source: string, scratch: string): void;
    /**
     * Write the native builder's generated workspace and let Go select its
     * version.
     *
     * When `compilerSource` is given, it names the directory in `useDirs` (the
     * build's proven copy, or the declared directory in a selection) of the
     * compiler source the project declared. Go's reading of its `go.mod` must
     * declare the compiler module of the workspace's line or the call throws
     * ({@link SourcePluginAdmission.requireCompilerSource}), and the overlay
     * declaring that compiler module is written as a workspace `replace`
     * directive instead of a `use` entry.
     *
     * @evidence contracts/common.md#principled-implementation Actual manifest records drive managed overlay filtering and replacement admission; Go work use supplies required directives.
     * @evidence contracts/common.md#clear-and-simple-design The writer shares one reader across source/overlay queries and delegates manifest interpretation to Go.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No ancestor workspace or fixed Go version substitutes for this generated workspace; Go errors propagate.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation Native paths use formatGoWorkPath for Go syntax, and subprocess wrappers preserve native execution.
     * @evidence contracts/performance.md#efficient-algorithms Traverses admitted overlay/replacement records and emits complete workspace text; delegated Go commands process manifests.
     * @evidence contracts/performance.md#reuse-equivalent-work A supplied reader shares manifest observations with the same prepared-context caller; otherwise a private reader is allocated.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Workspace files belong to the caller's scratch; captures are released by spawnGoTool and module records by the reader's enclosing load.
     */
    export function writeGoWork(scratchDir: string, useDirs: readonly string[], goBinary: string, pluginName: string, env: NodeJS.ProcessEnv, reader?: GoModReader, compilerSource?: string, projectRoot?: string, additionalProjectRoots?: readonly string[], root?: string): void;
    interface GoModReplacement {
        readonly modulePath: string;
    }
    interface GoModInfo {
        readonly modulePath: string | null;
        readonly replacements: readonly GoModReplacement[];
        readonly directives: NonNullable<GoModJson["Replace"]>;
    }
    /**
     * One selected-context manifest reader.
     *
     * @evidence contracts/common.md#principled-implementation Records are actual Go observations owned by the selected tool/environment context.
     * @evidence contracts/common.md#clear-and-simple-design One read method exposes only module identity and replacement policy inputs.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts This type does not certify filesystem stability or manufacture compiler metadata.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation The supplied directory uses native spelling.
     * @evidence contracts/performance.md#efficient-algorithms This type executes no algorithm.
     * @evidence contracts/performance.md#reuse-equivalent-work Reuse belongs to createGoModReader and its caller's load scope.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The type acquires no handles; the actual reader owns its record map.
     */
    export interface GoModReader {
        /**
         * Observe the module at this native directory within the reader context.
         * The optional diagnostic owner overrides the creating caller's label only;
         * it changes no selected-tool, environment or byte-content authority.
         *
         * @evidence contracts/common.md#principled-implementation The signature associates a native directory with the selected reader's Go-owned module and replacement observation.
         * @evidence contracts/common.md#clear-and-simple-design A directory and optional diagnostic label expose manifest policy without treating the label as native cache authority.
         * @evidence contracts/common.md#prohibited-implementation-shortcuts The signature supplies no parser, alternate selection policy or stability certificate.
         * @evidence contracts/common.md#meaningful-documentation Native prose states selected-context result ownership and the optional caller label, which changes failure attribution only.
         * @evidence contracts/portability.md#os-neutral-implementation The directory is a native filesystem path; its resolution belongs to the implementing reader.
         * @evidence contracts/performance.md#efficient-algorithms A method signature executes no algorithm; createGoModReader owns acquisition and parsing.
         * @evidence contracts/performance.md#reuse-equivalent-work Implementations supply observations within their selected tool/environment scope; this signature establishes no cross-context memo.
         * @evidence contracts/performance.md#bound-retention-and-release-resources The signature acquires no resource; record retention belongs to the reader's enclosing load or materialized build.
         */
        read(dir: string, diagnosticPlugin?: string): GoModInfo;
    }
    interface GoModJson {
        readonly Module?: {
            readonly Path?: string;
        };
        readonly Require?: readonly {
            readonly Path?: string;
            readonly Version?: string;
        }[];
        readonly Replace?: readonly {
            readonly Old?: {
                readonly Path?: string;
                readonly Version?: string;
            };
            readonly New?: {
                readonly Path?: string;
                readonly Version?: string;
            };
        }[];
    }
    /**
     * Read current manifest bytes and share identical Go parses within one pinned
     * selected-tool/load context, including copied scratch modules. An optional
     * registry shares native reader state from the first watch query onward; its
     * owner must keep one fixed effective environment and discard it on retry.
     * Caller views share that native state and syntax, while each default
     * diagnostic label remains with its current caller.
     *
     * An optional record store carries the Go environment-file discovery hint
     * across processes, and the parse of identical bytes by the same Go command
     * (#1729): every launch otherwise ran `go mod edit -json` on an unchanged
     * `go.mod`. A recorded parse is keyed by the manifest bytes, the content
     * identities of the launcher and of the `GOROOT/bin/go` the live `go env
     * -json GOROOT` reports, the `GOENV` file's bytes, and every `GO*`/`CGO_*`
     * variable the command receives. It is consulted and written only under the
     * same qualified tool witness that admits in-load sharing, so the live
     * witness query still runs on every load.
     *
     * @evidence contracts/common.md#principled-implementation Actual go mod edit JSON determines module/replacement identities; current bytes, selected/dispatched-tool metadata and Go's environment-file witness qualify reuse under the existing metadata-distinguishability premise. Environment values are copied at reader creation. Missing go.mod returns the existing empty module observation, and moving tool/manifest inputs cannot publish a parsed record.
     * @evidence contracts/common.md#clear-and-simple-design One factory acquires load-owned native reader state by selected tool; a thin caller view forwards its diagnostic label without duplicating the byte-content map. Current reads and post-parse byte/tool comparisons qualify insertion.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No custom Go manifest parser or global context-insensitive memo is introduced.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation Native path resolution and temporary cwd avoid deep Windows working-directory limits; the selected tool handles manifest syntax.
     * @evidence contracts/performance.md#efficient-algorithms Reader acquisition performs a selected-tool registry lookup; every nonmissing read qualifies tool/environment metadata and reads current manifest bytes. A cold or stale witness first observes the selected launcher; an unavailable or nonfile launcher skips optional environment acquisition and permits only the actual uncached parse attempt. An observed file lends its same pre-read stat to the witness before acquiring current Go values and GOENV evidence through the common reader, without a GOROOT walk. Only complete native GOENV/GOROOT locations qualify syntax sharing; a dispatched tool is witnessed before parsing. Unavailable native environment acquisition disables syntax sharing while preserving actual parse success or failure. Each distinct byte string that earns stable successful syntax in that tool epoch runs Go mod edit and complete JSON parsing once, then rechecks bytes/tool metadata before caching; copied manifests share that parse. Failed queries remain uncached and report the current caller's diagnostic label.
     * @evidence contracts/performance.md#reuse-equivalent-work The caller may share this reader only within one load and the same pinned tool/effective environment; parsed syntax is never native containment authority. Across loads only a parse recorded under the content identities of the bytes, both Go executables, the GOENV file and the Go variables is reused, and only under a qualified live tool witness. Caller views share native state while preserving failure attribution; diagnostic labels are not syntax cache inputs.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The map retains distinct manifest bytes and parsed syntax for its caller's load/build lifetime; process/output capture cleanup remains delegated.
     */
    export function createGoModReader(goBinary: string, pluginName: string, env: NodeJS.ProcessEnv, readers?: Map<string, GoModReader>, identities?: PluginContentIdentities.Store, projectRoot?: string): GoModReader;
    /**
     * Describe a failed Go launch without confusing missing cwd and missing tool.
     *
     * @evidence contracts/common.md#principled-implementation ENOENT means missing toolchain only when the selected absolute executable is not present; other failures retain executable/cwd/system error.
     * @evidence contracts/common.md#clear-and-simple-design One diagnostic adapter serves workspace and build commands.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A missing cwd is not mislabeled as a missing compiler.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation Native absolute-path/existence checks respect OS path semantics and original error codes.
     * @evidence contracts/performance.md#efficient-algorithms Fixed error/path checks and diagnostic text construction delegate native lookup costs.
     * @evidence contracts/performance.md#reuse-equivalent-work Current failure observations are interpreted independently, with no diagnostic cache.
     * @evidence contracts/performance.md#bound-retention-and-release-resources No native handle or retained failure registry is acquired.
     */
    export function goSpawnFailureMessage(action: string, pluginName: string, goBinary: string, cwd: string, error: Error): string;
    /**
     * The directory `TTSC_TSGO_SOURCE` names in env: the source of the Go module
     * the project's own compiler was built from, which plugin and compiler hosts
     * then build against in place of the revision ttsc pins. An existing symbolic
     * link or junction is followed to its physical directory, so the key, copy,
     * watch and report name one real directory. Missing targets and POSIX targets
     * without a UTF-8 spelling retain the declaration for native lookups.
     * Undefined when the variable is unset or empty. A relative path is refused,
     * since the builds of one load run from different working directories.
     *
     * @evidence contracts/common.md#principled-implementation The variable is read from the load's effective environment, as TTSC_TSGO_BINARY is, so a programmatic env override declares the source for exactly the builds it selects the compiler for. Native resolution supplies the physical path when it is representable. Otherwise the existing lexical path remains the I/O address and the host input proof compares the target witness separately.
     * @evidence contracts/common.md#clear-and-simple-design One accessor owns the variable's reading, its absolute-path rule and best-effort physical resolution; every overlay list, watch projection and the workspace writer ask it.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A relative value is refused instead of being resolved against whichever working directory a caller happens to have; failed realpath keeps the resolved lexical spelling rather than fabricating a physical path.
     * @evidence contracts/common.md#meaningful-documentation States what the directory is, when lexical spelling remains the I/O address, the undefined result and why a relative path is refused.
     * @evidence contracts/portability.md#os-neutral-implementation SidecarEnvironment.read applies the platform's variable-name policy, path.isAbsolute and path.resolve apply the native path grammar, and the native realpath witness distinguishes POSIX byte paths from directly usable strings.
     * @evidenceExclude contracts/performance.md#efficient-algorithms One environment read, path normalization and native realpath lookup own no population-processing strategy.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The caller owns a mutable environment and links may change, so no earlier reading has a validity identity to reuse.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Retains no state, handle or task.
     */
    export function compilerSource(env: NodeJS.ProcessEnv): string | undefined;
    /**
     * Read the lexical compiler source declaration before resolving its links.
     *
     * @evidence contracts/common.md#principled-implementation Preserves the absolute address whose current target selects the compiler.
     * @evidence contracts/common.md#clear-and-simple-design The physical source accessor and watch input selection share the environment read and validation.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A relative declaration fails under the existing working-directory contract.
     * @evidence contracts/common.md#meaningful-documentation Separates the reported declaration from the physical build root.
     * @evidence contracts/portability.md#os-neutral-implementation Uses native path grammar and environment-name identity.
     * @evidence contracts/performance.md#efficient-algorithms Performs one environment lookup and lexical normalization without reading the source tree.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Reads the caller's current environment each time.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Retains no state or handle.
     */
    export function compilerSourceDeclaration(env: NodeJS.ProcessEnv): string | undefined;
    /**
     * The overlay modules of a build or selection: base, the caller's ttsc and
     * shim overlays, with the project's compiler source when env declares one. As
     * an overlay the source is keyed, copied into the scratch tree and proven
     * against its key exactly as ttsc's own modules are, and {@link writeGoWork}
     * replaces the compiler module with it. Reporting among `pluginSources` and
     * watching do not come from the overlay list because ttsc's own overlays are
     * omitted from both; `loadProjectPlugins` adds the declared source to its
     * watch interests and build directories separately because it lies outside
     * the installed package. Without a declared source this is base itself.
     *
     * @evidence contracts/common.md#principled-implementation Overlays are the existing class of source outside the plugin that the builder keys, copies into the scratch tree and proves against its key, and writeGoWork replaces the compiler module with the declared overlay. Reporting among pluginSources and watching do not come from the overlay list because ttsc's own overlays are omitted from both; loadProjectPlugins adds the declared source to its watch interests and build directories because it lies outside the installed package. The premise is that every consumer of the overlay list calls this with the same environment, which the load's shared reading and the selection's helper provide.
     * @evidence contracts/common.md#clear-and-simple-design The caller keeps its own base list, and this adds at most one directory to it.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Without a declared source the caller's list is returned itself, so no existing key, copy or watch changes.
     * @evidence contracts/common.md#meaningful-documentation States what joining the overlays buys, who replaces the module, and the undeclared result.
     * @evidence contracts/portability.md#os-neutral-implementation Delegates the variable and path reading to compilerSource; the sort is the code-unit order the other overlay lists use.
     * @evidence contracts/performance.md#efficient-algorithms Copies and sorts the base list only when a source is declared; overlay lists hold tens of entries.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Recomputed from the current environment on each call; the load shares the resulting list through its readings.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The result is the caller's; nothing is retained.
     */
    export function withCompilerSource(base: readonly string[], env: NodeJS.ProcessEnv): readonly string[];
    /**
     * Discover the installed native compiler/shim module overlays of a compiler
     * target. Include the ttsc module, its bridges and their public facades.
     *
     * @evidence contracts/common.md#principled-implementation Existing ttsc and target shim go.mod files enter overlay selection under shared directory pruning policy; each line's tree is a separate directory, so one target's modules never enter another's workspace.
     * @evidence contracts/common.md#clear-and-simple-design One recursive walker gathers modules and one sort stabilizes ordering.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No guessed list of shim modules replaces current filesystem discovery.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation Native fs/path operations retain platform spelling and directory kinds.
     * @evidence contracts/performance.md#efficient-algorithms Visits admitted directory entries recursively and sorts discovered module paths; lookup and path-byte costs remain delegated.
     * @evidence contracts/performance.md#reuse-equivalent-work Each call observes installed layout afresh; contextual module readers separately reuse manifest content observations.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Directory arrays/path strings live only for this call/result; synchronous fs calls retain no open handle.
     */
    export function findTtscOverlayDirs(): readonly string[];
    export {};
}
