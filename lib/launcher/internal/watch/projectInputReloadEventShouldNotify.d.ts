import { type ProjectInputPathIdentityContext } from "../../../internal/pathIdentity/ProjectInputPathIdentityContext";
/**
 * Classify an exact execution-selection input ahead of ordinary project data.
 *
 * `changedInputs` carries fingerprint or membership deltas, so a filename-less
 * event can still select the cold lane. A named exact event selects the cold
 * lane only after the surrounding change detector admits the event; unchanged
 * bytes remain quiet before this classifier is observed.
 *
 * @param identities The decision's identity transaction; absence creates a
 *   native one for this classification alone.
 * @evidence contracts/common.md#principled-implementation Exact selection files and immediate resolution-directory entries choose execution reload; a strictly nested declared glob can explain its own ancestor's membership delta without exempting unrelated selection changes.
 * @evidence contracts/common.md#clear-and-simple-design Exact-file membership, immediate-entry membership and causal explanations have distinct helpers under one classification operation.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A data exemption must explain the same directory's observed delta, not cancel every reload because some unrelated data event occurred.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain caller admission, immediate-directory scope and strict glob exemptions with their reasons, following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation One filesystem identity transaction resolves both declared aliases and changed native paths, using actual case and link identity.
 * @evidence contracts/performance.md#efficient-algorithms Setup resolves F reload files, D reload directories and G literal glob roots into call-local collections. Named events and C deltas scan directory/glob predicates; an unexplained directory delta can additionally scan A supplied causes and G exemptions for matching directory entries. Duplicate declarations remain present. Costs include native identity/ancestor/case queries and path/key text, not only predicate counts; classification itself does not hash file contents and no population/text bound is imposed here.
 * @evidence contracts/performance.md#reuse-equivalent-work One transaction caches equivalent native identity/case resolutions for every helper in the same decision; a later event starts a fresh transaction so link retargets are observed.
 *
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Identity caches and predicate collections are local to one decision, without a resident historical cache or native handle.
 */
export declare function projectInputReloadEventShouldNotify(input: {
    causedBy?: readonly string[];
    changed?: string;
    changedInputs: readonly string[];
    reloadDirectories?: readonly string[];
    reloadFiles: readonly string[];
    globs?: readonly string[];
}, identities?: ProjectInputPathIdentityContext): boolean;
