/**
 * Observe Node's package selection before it canonicalizes symlinks. The caller
 * retains the current thread's selection, including any local hooks. This
 * helper contributes a lexical witness from Node's standard resolver.
 *
 * @evidence contracts/common.md#principled-implementation A Worker uses native preserve-symlinks and delegates createRequire with the request's conditions. When the native hook is bypassed, only a matching worker startup configuration can supply a result.
 * @evidence contracts/common.md#clear-and-simple-design One lazy worker owns bounded synchronous queries and can serve both package manifests and direct config entries.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Only resolver conditions reach worker startup. Preloads, loaders, memory flags and NODE_OPTIONS are omitted, and failures supply no guessed path.
 * @evidence contracts/common.md#meaningful-documentation States the difference between the witness and the caller's resolver with local hooks.
 * @evidence contracts/portability.md#os-neutral-implementation Node worker and module APIs carry string paths. Windows does not need a witness for invalid POSIX names.
 * @evidence contracts/performance.md#efficient-algorithms The first POSIX package request starts one worker. Later queries use one bounded wait and one native resolution without relaunching the runtime or scanning directories in ttsc.
 * @evidence contracts/performance.md#reuse-equivalent-work One worker accepts different condition sets through native request hooks. Node owns its internal caches, which do not witness later files.
 * @evidence contracts/performance.md#bound-retention-and-release-resources One unreferenced worker is retained per caller isolate and each port is closed after its request. A failed transport is retired and does not retry on subsequent lookups.
 */
export declare function observeLexicalPackagePath(from: string, specifier: string, conditions?: readonly string[]): string | undefined;
