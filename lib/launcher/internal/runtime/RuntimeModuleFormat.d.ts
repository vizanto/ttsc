import type { OwningModuleOptions } from "./OwningModuleOptions";
/**
 * The runtime's module format (ES module or CommonJS) for a TypeScript file.
 * For supported checked-project settings, classification follows the pinned
 * TypeScript-Go emit precedence; unowned sources use this runtime's nearest
 * package-scope policy, not a full Node loader validation or syntax detector.
 *
 * The runtime serves compiled JavaScript under the `.ts` URL, and Node must be
 * told the format of that JavaScript. Guessing from the text would disagree
 * with the emit whenever a file's syntax and its configuration differ, so the
 * answer comes from the extension, the owning project's options, and the
 * package `type`, in the supported emit order. Unreadable or malformed present
 * manifests use CommonJS/no-declaration here rather than reporting a package
 * parse error; cached scope observations are not invalidated by later
 * mutation.
 *
 * @evidence contracts/common.md#principled-implementation Extension, dependency package declaration and effective module/target determine supported checked-emit format in pinned upstream order; unowned sources use the runtime's nearest-scope CommonJS fallback policy without claiming full Node loader equivalence.
 * @evidence contracts/common.md#clear-and-simple-design One classifier owns format policy with private option normalization and package-scope lookup helpers, keeping hooks from independently guessing authored syntax.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Documented compiler precedence replaces source-text sniffing; node_modules is the upstream package-metadata boundary rather than a hardcoded consumer exception.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain supported emit precedence, unowned-source and malformed-manifest policy, package override scope and cache invalidation limits.
 * @evidence contracts/portability.md#os-neutral-implementation Native path.dirname/fs select package scopes; node_modules matching is upstream's exact protocol segment rather than a guessed filesystem case policy.
 * @evidence contracts/performance.md#efficient-algorithms Classification processes filename/option text; uncached scope lookup walks ancestor paths with native stat/read and uncapped JSON-byte costs, then fills visited directory keys. Cached scope map access avoids new native reads but still processes path keys; no fixed wrapper count bounds native latency.
 * @evidence contracts/performance.md#reuse-equivalent-work This module instance shares its first scope observation across default and explicit-declaration decisions. No watcher or invalidation revisits a changed manifest, so reuse relies on the caller's stable package-scope premise rather than tracking Node's independent loader state.
 * @evidence contracts/performance.md#bound-retention-and-release-resources packageTypeCache retains directory-key text and shared scope answers without eviction while this module instance remains reachable, growing with observed scopes. Native reads retain no descriptor, and this cache does not own loaded modules or their release.
 */
export declare namespace RuntimeModuleFormat {
    /**
     * Classify supported checked emit from configuration and package scope, never
     * by sniffing emitted text or validating the full Node loader contract.
     *
     * The file extension is authoritative first (`.mts`/`.mjs` → module,
     * `.cts`/`.cjs` → commonjs): tsgo records these in
     * `GetImpliedNodeFormatForFile`, then its emit worker consumes that metadata
     * or preserves the explicit extension for non-node module kinds.
     *
     * After that the decision belongs to the project that emitted the file, so
     * `options` is the whole compiler-option pair tsgo consults, not just
     * `module`: an absent `module` is NOT "ask Node", it is "derive the kind from
     * `target`" (tsgo's `getEmitModuleKind`), and TypeScript 7 defaults `target`
     * to the latest standard, which means ES modules. A source-shipping
     * dependency under `node_modules` can override this with an explicit package
     * `type` for every module kind. Otherwise only the `node*` family defers to
     * the nearest package `type`.
     *
     * `options` is `null` when the caller has no recorded checked preparation for
     * the file, as in the orphan-source lane. The runtime's package-scope policy
     * applies: supported `type` decides, otherwise CommonJS is returned,
     * including a present unreadable/malformed manifest.
     *
     * @evidence contracts/common.md#principled-implementation Authoritative extension wins, then a node_modules package's explicit declaration, then the owning compiler's effective kind and node-family scope rule; this preserves the format of checked emit instead of treating absent module as an unowned file.
     * @evidence contracts/common.md#clear-and-simple-design The ordered classifier delegates package lookup and option defaulting to focused private helpers while keeping precedence visible in one function.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No source sniffing or project-specific exception supplies a format; package overrides are constrained by the actual upstream source metadata boundary.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain supported extension/options precedence, dependency overrides and null ownership, including the runtime's CommonJS malformed-manifest fallback rather than certifying all Node loader behavior.
     * @evidence contracts/portability.md#os-neutral-implementation Native ancestor traversal locates manifests; exact extension and node_modules protocol spelling are distinguished from filesystem case sensitivity.
     * @evidence contracts/performance.md#efficient-algorithms Filename suffix/segment and option normalization process their text; at most one uncached ancestor scope walk adds native stat/read, manifest bytes and visited path-key storage. Both scope questions share the map answer, avoiding repeat native reads without making path work or latency constant.
     * @evidence contracts/performance.md#reuse-equivalent-work Explicit-declaration and default consumers share the instance's first nearest-scope observation under stable package metadata; later filesystem mutation does not invalidate that answer, and owning project options still classify independently.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Native reads leave no retained handle; the namespace retains observed directory keys and scope answers without eviction while its instance remains reachable. Per-walk ancestor chains and decoded manifest data are temporary; this operation does not own emitted artifact storage.
     */
    function moduleFormat(filename: string, options: OwningModuleOptions | null): string;
}
