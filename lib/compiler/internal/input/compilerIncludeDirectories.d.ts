/**
 * The directories the compiler lists for a project, as its config chain
 * declares them, or undefined when the compiler arguments restate the type
 * options, whose values only a compiler query could tell.
 *
 * Each declaration is taken from the config nearest the project that has it,
 * whatever its value, and `include`, `exclude` and `files` take effect only as
 * arrays, as the compiler merges them through `extends`. Their paths resolve
 * against the owning config's directory, or against the project's own one for a
 * `${configDir}` template, as the compiler resolves them. An include base is
 * listed, and below a wildcard, or below a directory an include names, every
 * directory the compiler's matcher could enter: it never enters a hidden or
 * package directory there unless a later literal names one, nor a directory a
 * literal `exclude` names. A default `exclude` is not applied: it consists of
 * the output directories, which the runtime build moves out of the project.
 * Type roots are listed only when `types` holds `"*"`, the only value that
 * makes the compiler list them.
 *
 * @param configPaths The project's config chain, base configs first.
 * @param compilerArgs The compiler arguments the project is compiled with.
 * @returns The include bases with the descent below them, and the listed type
 *   roots.
 * @evidence contracts/common.md#principled-implementation Include, exclude, types and typeRoots are read from the config that owns each under the compiler's `extends` merge, resolved as the compiler resolves them; descent is refused only where the compiler's matcher provably never enters.
 * @evidence contracts/common.md#clear-and-simple-design One reader of the declarations behind the compiler's directory listing, shared by the build's recorded observations and the watch's registration inspection.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Restated type options and wildcard excludes are never guessed: the former returns undefined, and the latter refuse no descent.
 * @evidence contracts/common.md#meaningful-documentation The prose states which config owns each declaration, what the descent skips and when type roots are listed.
 * @evidence contracts/portability.md#os-neutral-implementation Paths resolve through path.resolve and split on either separator; package names compare case-insensitively as the compiler's matcher does.
 * @evidence contracts/performance.md#efficient-algorithms One parse per config in the chain; the descent is constant-time per name.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each caller reads the chain when its declarations are current; callers own the reuse.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The result holds the include bases, the literal excludes and the type roots, and transfers to the caller.
 */
export declare function compilerIncludeDirectories(configPaths: readonly string[], compilerArgs: readonly string[]): {
    includes: {
        base: string;
        recursive: boolean;
    }[];
    descends: (directory: string, name: string) => boolean;
    typeRoots: string[];
} | undefined;
