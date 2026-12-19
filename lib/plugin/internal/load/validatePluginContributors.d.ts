import type { ITtscPlugin } from "../../../structures/ITtscPlugin";
/**
 * Validate contributor records before native host compilation.
 *
 * The source preflight requires an immediate regular filename ending in .go but
 * not _test.go. It does not parse package syntax, build constraints or platform
 * suffixes; actual Go compilation owns buildability.
 *
 * @evidence contracts/common.md#principled-implementation Ordered checks establish unique names and absolute sources. Lossless physical qualification precedes directory admission and a regular non-test Go filename check. These checks do not certify Go buildability or freeze filesystem identity.
 * @evidence contracts/common.md#clear-and-simple-design One traversal owns contributor admission; a private directory predicate isolates regular non-test filename discovery.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The actual loader now calls this unchanged guard; unit callers do not replace contributor compilation or transport assertions.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes filename preflight from actual buildability. A physical source must have a lossless string path.
 *
 * @evidence contracts/portability.md#os-neutral-implementation Native absolute-path validation, stat and listing operate on the source qualified by the shared lossless physical resolver.
 * @evidence contracts/performance.md#efficient-algorithms Each contributor is checked with indexed seen-name membership and one direct directory listing, without recursive payload scans. Name regex/hash and path/entry text, native existence/stat/realpath operations and complete immediate-entry materialization contribute cost; record count alone does not bound that work.
 * @evidence contracts/performance.md#reuse-equivalent-work Within one request the seen-name set avoids repeated name searches; filesystem admission is reobserved because callers may mutate contributor source between requests.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Name sets and directory listings are invocation-local; returned ordered records transfer to the caller. Their bytes grow with accepted records and names/paths, while a listing materializes all immediate entries; no population ceiling or historical cache is owned here and synchronous filesystem APIs retain no open handle.
 */
export declare function validatePluginContributors(plugin: ITtscPlugin): readonly {
    name: string;
    source: string;
}[] | undefined;
