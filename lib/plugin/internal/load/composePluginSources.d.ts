import type { ITtscPlugin } from "../../../structures/ITtscPlugin";
import type { ProjectPluginEntries } from "./ProjectPluginEntries";
/**
 * Resolve descriptor composition from the original ordered plugin records.
 *
 * One-hop redirects inherit source, contributors and host capabilities from
 * their aggregate without cascading through another redirected descriptor.
 * Conflicting aggregates, reciprocal cycles and target-owned contributors are
 * rejected before any Go producer is built. Input records are not mutated.
 *
 * @evidence contracts/common.md#principled-implementation Uses original descriptor identities for every alias edge, detects reciprocal cycles and conflicting owners, and copies only the selected aggregate host fields; nontransitive composition cannot read a previously redirected answer.
 * @evidence contracts/common.md#clear-and-simple-design Pure composition owns redirects while descriptor evaluation and native compilation remain in loadProjectPlugins; the private matcher compares only exact declared name or transform specifier.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No plugin-name exception or guessed source identity permits a redirect; incompatible target contributors and ambiguous aggregate owners fail with their existing diagnostics.
 * @evidence contracts/common.md#meaningful-documentation Native prose states one-hop inheritance, original-record lookup, nonmutation and rejection before native build; inline comments explain contributor and capability ownership.
 * @evidence contracts/performance.md#efficient-algorithms For n plugins, a aggregates and T total declared aliases, initial scan and alias indexing take O(n + T) time. Reciprocal-cycle checks and redirect selection look up matching aggregates by exact plugin name and transform specifier through the alias map instead of nested aggregate scans; trimming, map hashing/equality and redirected record spreads still depend on alias/name/specifier text lengths and enumerable field counts.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Composition uses this invocation's original descriptors and entry aliases; it owns no completed-answer cache or cross-request sharing.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Initial aggregate entries, the alias index, per-aggregate alias Sets and redirected shallow records are invocation-local or returned to the caller; shared contributor/capability objects remain borrowed descriptor values. No history or live handle is acquired.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation This body compares declared names and transform specifiers as exact aliases and transfers source/contributor/capability values without resolving a path, opening a file or launching a process. Native source identity and building remain loader responsibilities.
 */
export declare function composePluginSources(entries: readonly ProjectPluginEntries.ProjectPluginEntry[], plugins: readonly ITtscPlugin[]): ITtscPlugin[];
