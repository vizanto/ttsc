/**
 * Resolve one `extends` specifier using ttsc's shared file-candidate rule and
 * Node package resolution from the declaring config.
 *
 * - A specifier naming a file (host-absolute, `./`, or `../`, after `\` is folded
 *   into `/`) resolves to the first candidate that is a regular file
 *   (`tsconfigExtendsFileCandidates`), under the spelling it was reached by.
 * - Any other specifier is resolved like a module from the declaring config: a
 *   bare package root selects its preset through `package.json#tsconfig`, then
 *   Node's resolver is asked for the specifier and for the specifier with
 *   `.json` appended. Selected module paths use realpath when it succeeds and
 *   retain the selected spelling when it fails. A known non-UTF-8 physical path
 *   is rejected before reading. On POSIX a lexical Node resolution can detect a
 *   discarded alias while the caller's selected result remains authoritative.
 *   Node's resolver does not reproduce every TypeScript-Go module condition or
 *   expose its full search topology; observers therefore cannot certify
 *   module-chain freshness.
 *
 * The one rule both of the workspace's config readers use: ttsc's project
 * reader canonicalizes the answer before it reads the chain further, and
 * `@ttsc/unplugin` keeps the spelling, since TypeScript anchors a relatively
 * extended config at the path it was reached by.
 *
 * @param tsconfig The declaring config, as the reader named it.
 * @param specifier The `extends` value as written.
 * @param onInput Optional observer of lexical file candidates and selected
 *   module/manifest paths. Module search topology is not completely observed.
 * @returns The extended config's path.
 * @throws When the specifier names nothing, or a preset's `package.json` does
 *   not parse, naming what failed in ttsc's voice.
 * @evidence contracts/common.md#principled-implementation File inheritance uses exact/.json candidates within the shared host-native classification; bare preset manifests and Node's module resolver supply package selection without claiming universal compiler module-condition parity or complete observed search topology.
 * @evidence contracts/common.md#clear-and-simple-design One shared config resolver owns file-versus-module selection, with a small manifest-preset helper and an optional input observer rather than a parallel package resolver.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The .json fallback and manifest tsconfig field address supported compiler differences; selected malformed manifests are errors rather than swallowed faults or fixture-specific paths.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc distinguishes lexical file spelling, physical module identity, preset selection and observation limits; param and acknowledgment spacing follows the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native createRequire owns package resolution from the declaring config. A POSIX worker with Node's preserve-symlinks option can witness a lossy result without selecting a different package or overriding live local hooks.
 * @evidence contracts/performance.md#efficient-algorithms File selection performs at most two native stats plus path text construction. Package branches can resolve a manifest and entrypoint, parse manifest bytes and qualify native paths. POSIX shares one lazy worker and asks it once per attempted package resolution. Node owns search costs.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This resolver owns no result cache; Node's internal module-resolution cache is outside its control and therefore cannot justify an owning freshness proof.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources All paths, require objects and parsed manifest data belong to this invocation; no cache registry or process handle is acquired here.
 */
export declare function resolveTsconfigExtends(tsconfig: string, specifier: string, onInput?: (file: string) => void): string;
