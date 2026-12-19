/**
 * Select an existing system temporary directory outside the current project. An
 * ambient TEMP can be a missing or redirected project path. Resolve both sides
 * before allocation and fall back to an existing platform temp directory. On
 * Windows the account profile still supplies a candidate when USERPROFILE was
 * redirected. A Git worktree or workspace declaration expands a nested
 * project's boundary. The temp path's ancestry also exposes projects outside
 * the invocation directory. An operation that reads several projects can supply
 * their roots together. A temp candidate needs a lossless string spelling.
 *
 * The OS account's home directory, read from the account database rather than
 * from `USERPROFILE` or `HOME`, contains the platform temp directory on
 * Windows, so a marker there does not make the profile a project. The
 * invocation directory bounds placement only when it holds a project marker
 * itself (`invocationRoot`). An unmarked one inside a project is already
 * covered by that project's markers.
 *
 * When no system directory qualifies, the project's private
 * `node_modules/.cache/ttsc/temp` is returned (`installationTemp`), so every
 * owner of private state shares one placement policy instead of failing or
 * turning its state off. The call throws only when that is unavailable too.
 *
 * @evidence contracts/common.md#principled-implementation Both sides are physically resolved. Supplied project roots, a marked invocation directory, their worktree boundaries and project markers along the temp ancestry block placement for every candidate, including the Windows account temp supplied independently of USERPROFILE. Only the OS account home's own markers are exempt. The ignored installation cache is the one project location the #1888 policy admits.
 * @evidence contracts/common.md#clear-and-simple-design One selector serves every owner of private state, with the installation directory as its last candidate. Each caller owns any required mkdir, payload and cleanup below the returned physical path.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The function never creates a missing TEMP. The only directory inside a project it returns is the physically verified private directory below `node_modules`.
 * @evidence contracts/common.md#meaningful-documentation The prose states why ambient TEMP is insufficient, what expands the project boundary, which markers and roots do not, and the installation fallback.
 * @evidence contracts/portability.md#os-neutral-implementation Native realpath expands links and junctions. Candidate paths must round-trip through strings, and a raw POSIX project root can still contribute ancestors representable by a string.
 * @evidence contracts/performance.md#efficient-algorithms Bounded candidate and project ancestry walks use filesystem lookups without enumerating directories or reading manifests. Windows account lookup runs only after the ambient candidates are refused. The account home is resolved once per process.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A changed mount or TEMP setting requires a fresh observation.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Only the installation fallback creates directories, and only after every system candidate was refused. No handle is retained.
 */
export declare function systemTempOutsideProject(projectRoot: string, additionalProjectRoots?: readonly string[]): string;
/**
 * Find verified system temp parents in preference order. Each caller owns
 * allocation and can advance past a parent that refuses its write. The current
 * synchronous task's project roots join those passed by the caller. The
 * project's installation directory comes last, and a deterministic child below
 * it qualifies.
 *
 * @evidence contracts/common.md#principled-implementation Each temp candidate lies outside supplied project roots and marked project ancestry other than the OS account home. A deterministic writable child additionally excludes a selected project anywhere below that tree. The invocation directory joins as a project only when it holds a marker.
 * @evidence contracts/common.md#clear-and-simple-design Candidate and deterministic-child checks share one marker walk. Callers own native alias validation and allocation of child paths.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing and excluded system candidates are skipped without writing, and a qualified parent cannot stand in for child qualification. Only the installation directory is created, after every system candidate.
 * @evidence contracts/common.md#meaningful-documentation The comments describe preference order, child ownership, and the shared scope boundary.
 * @evidence contracts/portability.md#os-neutral-implementation Lossless native realpath and path-relative checks establish physical parent identity. Child and marker checks use raw POSIX bytes when a selected project lacks a native string spelling. The account home comes from the OS account database on every platform.
 * @evidence contracts/performance.md#efficient-algorithms Bounded candidate lists and ancestor walks use metadata, without enumeration. Later candidates are observed only on demand. A child check walks its ancestors and reobserves nominated roots.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each iteration qualifies the current layout independently.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Traversal-local path sets are released when iteration ends. No handle is acquired, and the installation directory persists as ignored project cache.
 */
export declare namespace systemTempOutsideProject {
    /** Recognize a marker in a native directory listing. */
    function isProjectMarker(name: string): boolean;
    /** Yield each verified parent and the spelling supplied by its source. */
    function candidates(projectRoot: string, additionalProjectRoots?: readonly string[]): Generator<{
        spelling: string;
        directory: string;
    }>;
    /**
     * Return the project's private directory `node_modules/.cache/ttsc/temp`
     * below the nearest physical installation above the project root, creating
     * missing components, or `undefined` when no installation can hold it.
     * Project discovery and file watchers already skip `node_modules`, so it is
     * the one place inside a project that may hold ttsc's private state (#1888).
     * {@link candidates} yields it after every system candidate. A linked,
     * misnamed or non-directory component refuses the location.
     */
    function installationTemp(projectRoot: string): string | undefined;
    /**
     * Qualify a deterministic writable tree below a selected temp parent. A
     * project may begin inside that parent, so the parent alone is insufficient.
     * The caller checks that the child's existing components do not follow links.
     * A tree inside a project's {@link installationTemp} is private by
     * construction and qualifies.
     */
    function allowsChild(directory: string, projectRoots: readonly string[]): boolean;
    /**
     * Whether a prospective path lies inside an existing installation's private
     * directory ({@link installationTemp}) whose physical spelling is the path's
     * own, so no component above it is a link. A caller with its own project
     * containment check admits this one private directory inside a project.
     */
    function withinInstallationTemp(directory: string): boolean;
    /**
     * Return the invocation directory as a project root when it holds a project
     * marker, and nothing otherwise. A shell started in the home directory, or
     * any unmarked parent of TEMP, is not a project the operation reads. Callers
     * add it this way wherever the invoking directory bounds private storage.
     */
    function invocationRoot(directory: string): string[];
    /**
     * Whether a directory lies outside every marked project tree: no project
     * marker at it or an ancestor, except the OS account home's own. A caller
     * with its own candidate order applies the same boundary {@link candidates}
     * applies to every system temp parent.
     */
    function outsideProjectTrees(directory: string): boolean;
    /**
     * Report whether a project marker lies at `start` or one of its ancestors,
     * other than at `exempt`, the OS account's home directory, whose markers do
     * not make the profile a project.
     */
    function markedAncestry(start: string, exempt: string | undefined): boolean;
}
