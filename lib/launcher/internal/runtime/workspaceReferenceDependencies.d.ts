/**
 * Discover transitive workspace project `references` of `tsconfig` whose
 * packages expose TypeScript source under the active Node export conditions.
 *
 * `RuntimeDependencyPrebuild` normally warms only the dependency projects
 * recorded by a previous run (`.dependencies.json`), so the first cold start of
 * a monorepo app with many referenced workspace packages compiled each package
 * serially on its first import. Seeding the first run from declared project
 * `references` whose `package.json` actually resolves to TypeScript under the
 * active Node conditions (`--conditions` / `-C` from `execArgv` and
 * `NODE_OPTIONS`, plus Node's built-in conditions) lets prebuild workers start
 * compiling those packages immediately in parallel beside the entry build,
 * without wasting work on packages that only export compiled JavaScript under
 * the current conditions (samchon/ttsc#2122).
 *
 * @param tsconfig Entry project configuration path.
 * @param execArgv Node `process.execArgv` tokens for the current runtime.
 * @param nodeOptions Optional `NODE_OPTIONS` environment string.
 * @returns Deduplicated absolute paths of referenced workspace `tsconfig` files
 *   likely to be loaded from TypeScript source at runtime.
 * @evidence contracts/common.md#principled-implementation Only existing transitive project references outside `node_modules` whose package manifest exposes a non-declaration TypeScript target under the actual active Node export conditions are selected.
 * @evidence contracts/common.md#clear-and-simple-design Condition extraction, transitive reference walking and package-export target inspection are small, self-contained helpers in one module.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No package name or condition name such as `development` is hardcoded: active conditions come from Node argv/environment and target extensions come from each package's actual `exports` or `main`.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains why cold-start prebuilding seeds from `references`, how active conditions prevent wasted builds, and the return contract.
 * @evidence contracts/portability.md#os-neutral-implementation Native `node:path` resolution and `fs.statSync` handle project reference paths and package boundaries across Windows and POSIX without shell parsing.
 * @evidence contracts/performance.md#efficient-algorithms Breadth-first/stack traversal visits each distinct referenced config at most once with a visited set; manifests and configs are small JSON reads.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Discovery runs once when no prior dependency record exists; the hint store owns cross-run persistence.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Only the returned array of config paths survives the call; visited sets and parsed manifests are call-local.
 */
export declare function workspaceReferenceDependencies(tsconfig: string, execArgv: readonly string[], nodeOptions?: string): string[];
