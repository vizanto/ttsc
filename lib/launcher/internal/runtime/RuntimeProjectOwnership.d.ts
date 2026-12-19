/**
 * Physical installed-source and owning-project authority for runtime loading.
 *
 * @evidence contracts/common.md#principled-implementation A shared native installed-directory predicate governs both project traversal and whether a source root belongs to the user. Physical workspace paths retain their own authority.
 * @evidence contracts/common.md#clear-and-simple-design One namespace owns the related decisions and nearest-config cache; compiler module-format precedence remains a separate owner.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Native physical identity proves alternate installed spellings without OS-wide case folding, consumer exceptions or foreign filesystem replacement.
 * @evidence contracts/common.md#meaningful-documentation Public method prose states physical-path preconditions, nearest own-config priority and current cache validation.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The namespace groups operations; each method documents native path and filesystem authority.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace groups operations; methods choose their algorithms.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Cache validity belongs to nearestTsconfig.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Cache retention belongs to nearestTsconfig.
 */
export declare namespace RuntimeProjectOwnership {
    type Observe = (paths: readonly string[], observed?: string) => void;
    /**
     * Whether a checked build from `tsconfig` crosses into another local package
     * with its own compiler config. `real` is the physical source path. Package
     * and workspace boundaries are stable for the runtime process. Package
     * membership uses workspace-relative patterns.
     *
     * @evidence contracts/common.md#principled-implementation The prepared project's workspace must discover the source package, including through a link. The nearest compiler config is within that package. An installed target or a rooted pattern leaves the existing entry selection in place.
     * @evidence contracts/common.md#clear-and-simple-design This predicate owns the exception to checked build selection. The ordinary dependency lane still resolves project references and builds its own output.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Physical installed boundaries, package manifests and actual nearest configs drive selection without predicting plugin output.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the physical path and stable process premises.
     * @evidence contracts/portability.md#os-neutral-implementation Native realpath and path traversal preserve case and alias behavior. Relative containment uses the shared native path predicate.
     * @evidence contracts/performance.md#efficient-algorithms The scope walk shares visited suffixes. The first cross-package candidate with its own config scans the selected glob roots. It resolves each matching directory spelling once, even when it contains multiple manifest files. Later candidates use the same membership set.
     * @evidence contracts/performance.md#reuse-equivalent-work Cached directories, prepared config scopes and discovered membership share stable runtime package observations. Nearest config selection retains its own validation.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The process retains a scope entry per visited directory and selected config, plus each reached workspace's glob patterns and observed package roots. Reads leave no open handle.
     */
    export function hasWorkspaceDependencyConfig(real: string, tsconfig: string): boolean;
    /**
     * Resolve package ownership for one emit. Watch cycles may discover new
     * manifests, links, nested packages or nearer configs. Only sources in this
     * invocation share the selected workspace and directory walks. Supply
     * physical source paths. The observer receives the kinds used for selection.
     *
     * @evidence contracts/common.md#principled-implementation Each source uses the nearest config within its own listed package. The scope walk already excluded installed directories. Crossing the package root could select a different package's config.
     * @evidence contracts/common.md#clear-and-simple-design Both runtime and emit use the same dependency root. The emitter can compare the entry package with the workspace root before enumerating other candidates.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Workspace presence comes from the actual pnpm manifest; no package-name or layout convention is assumed.
     * @evidence contracts/common.md#meaningful-documentation The comment states the source spelling, observer and cache lifetime.
     * @evidence contracts/portability.md#os-neutral-implementation Native realpath and dirname traversal preserve platform spelling.
     * @evidence contracts/performance.md#efficient-algorithms Each reached directory contributes at most one config stat, including the observation. The first candidate with a config resolves workspace membership.
     * @evidence contracts/performance.md#reuse-equivalent-work Package lookup uses manifest presence from bounded discovery. Siblings reuse the nearest config or absence from each visited ancestor in the same package. A new emit discards all answers.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The build retains visited directories and bounded package candidates until the caller releases its scope. Synchronous lookups retain no handles.
     */
    export function workspaceBuild(tsconfig: string, observe?: Observe): {
        root: string;
        workspaceRoot: string;
        directory: string;
        candidates: () => readonly string[] | null;
        owner(real: string): string | null;
    } | undefined;
    /**
     * Whether a physical source path passes through an installed directory. A
     * linked workspace physically outside that directory remains user source.
     * Alternate spellings count only when the native lowercase installed spelling
     * resolves to the same physical directory; failed identity reads prove none.
     *
     * @evidence contracts/common.md#principled-implementation Native dirname traversal applies the same installed-directory identity used by config lookup. Source callers have already resolved links, so installed links to outside workspace targets do not transfer package authority.
     * @evidence contracts/common.md#clear-and-simple-design One ancestor walk delegates the installed spelling decision to the shared private predicate.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A lowercase candidate routes a native identity query; it never establishes case equivalence on its own. No runtime source or root gate is bypassed.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs identify the physical-source precondition, workspace behavior and failed identity boundary.
     * @evidence contracts/portability.md#os-neutral-implementation Native path.dirname preserves platform separators and POSIX backslashes as filename data. realpathSync.native proves actual aliasing without an OS-name casing policy.
     * @evidence contracts/performance.md#efficient-algorithms The walk visits path ancestors and only possible alternate installed basenames incur two native identity reads. Depth and native resolution cost are input-dependent.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Mutable native alias topology is observed for each call rather than retained as a platform capability.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The synchronous walk retains no handles or historical identities.
     */
    export function isInstalledPackageSource(real: string): boolean;
    /**
     * The nearest own tsconfig above a physical source, stopping before the
     * consumer across an installed directory. A package's nearer config wins.
     *
     * Cached walks recheck both candidate files and the native boundary topology.
     * Creating/deleting a config or adding/removing an installed alias therefore
     * cannot retain an earlier consumer or isolated selection. The observer
     * brackets config candidates and alternate directory identities for
     * descriptor dependency recording; it does not pin the filesystem during
     * compilation.
     *
     * @evidence contracts/common.md#principled-implementation Upward traversal selects the first existing config before the installed boundary. Cache entries retain ordered candidates and their stopping boundary; current candidate and native topology checks establish whether the old selection still applies.
     * @evidence contracts/common.md#clear-and-simple-design The same private predicate serves fresh lookup, cached topology validation and installed-source classification. One directory-keyed cache shares the walked suffix without a second casing policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Native file kind and physical alias identity determine selection. Cache invalidation corrects changed inputs directly without caller-specific retries, source gating bypasses or foreign mutation.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs state nearer package-config priority, physical source authority, topology invalidation and the observer's limits.
     * @evidence contracts/portability.md#os-neutral-implementation path.dirname/join and native realpath/stat preserve actual directory spelling and physical links. Alternate spelling succeeds only through observed native aliasing on that filesystem.
     * @evidence contracts/performance.md#efficient-algorithms Fresh lookup walks ancestors and stats each candidate until selection or boundary. Warm lookup rechecks its ordered candidates and possible installed-boundary identities; storing candidate suffix arrays can retain quadratic references over a deep newly walked chain, as with the existing cache representation.
     * @evidence contracts/performance.md#reuse-equivalent-work Directory entries share equivalent suffix walks only while current nearest candidate and stopping-boundary topology agree. Descriptor observations bracket cached candidate liveness and native alias comparisons; no cross-process cache authority is inferred.
     * @evidence contracts/performance.md#bound-retention-and-release-resources This module-lifetime cache retains one entry per observed directory with no explicit capacity or eviction beyond invalidated entries. Queries retain no native handle/task; the runtime process owns cache lifetime and descriptor recording resources.
     */
    export function nearestTsconfig(file: string, observe?: (candidates: readonly string[]) => void): string | null;
    export {};
}
