import type { ITtscProjectInputSnapshot } from "../../../structures/internal/ITtscProjectInputSnapshot";
/**
 * Decide whether an event that named no declared input can still have moved
 * one.
 *
 * The admitted set narrows which named events lead a watch session to re-read
 * and re-hash its declared corpus, and both directions cost: too narrow drops
 * an atomic replacement, too wide re-fingerprints on every entry an install
 * creates. Exported so that boundary is pinned directly instead of being
 * inferred from a rebuild that a silent rescan and a skipped rescan produce
 * identically.
 *
 * @evidence contracts/common.md#principled-implementation Declaration ancestry, non-recursive reload-directory boundaries and admitted glob trees decide whether an unnamed input may have moved, covering replacement events named after an arriving sibling and creation of a previously absent reload directory.
 * @evidence contracts/common.md#clear-and-simple-design A shared declaration-anchor predicate separates replacement ancestry from immediate reload-directory and glob admission.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Admission follows published declarations rather than hardcoded node_modules exclusion or unconditional whole-project rescanning; reload directories admit only themselves, their immediate entries, their ancestors/siblings and descendants of a previously absent reload directory.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain lost replacements and unnecessary corpus scans with their reasons, following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native path operations and transaction-owned physical containment qualify event paths and glob roots with actual case semantics.
 * @evidence contracts/performance.md#efficient-algorithms Up to two anchor checks visit file/reload/glob declarations before non-recursive reload-directory and G glob branches; each glob can scan P borrowed previous members. Native directory stat runs at most once per call; delegated identity/ancestor/case observations plus literal-root/path/key text are additional costs. Short-circuiting can stop earlier; populations/text are uncapped and this predicate does not read or hash corpus contents.
 * @evidence contracts/performance.md#reuse-equivalent-work The caller can share one identity transaction with event matching and later classification; repeated resolutions within this decision use that transaction's cache.
 *
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources No watcher, historical event population or resident cache is acquired by this admission predicate.
 */
export declare function projectInputTopologyMayAffect(snapshot: ITtscProjectInputSnapshot, location: string, previous: ReadonlyMap<string, string>, identities?: import("../../../internal/projectInputPathIdentity").FilesystemPathIdentityContext): boolean;
