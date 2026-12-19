/**
 * Find each link in the supplied native paths and their first blocked
 * components. Linked mode includes an endpoint only after following a link.
 * Follow links before scanning the remaining suffix so a link in a target path
 * can be observed independently of the original alias. If supplied, the byte
 * callback receives POSIX entries that cannot round-trip through UTF-8. A
 * directory callback receives an endpoint only when the walk reached it.
 *
 * @evidence contracts/common.md#principled-implementation Native lstat and readlink expose links and blocked components. Native link expansion precedes dot-parent steps. A sixty-four-link bound stops cycles and expanding targets.
 * @evidence contracts/common.md#clear-and-simple-design Watch and LSP callers share path expansion and own their own subscriptions and fingerprints.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Access errors stop traversal without claiming another link or a missing entry.
 * @evidence contracts/common.md#meaningful-documentation States why a target path needs its own scan.
 * @evidence contracts/portability.md#os-neutral-implementation Uses native roots and link metadata, including junctions. POSIX byte paths use Latin-1 as a reversible internal component representation and return to bytes before native observations.
 * @evidence contracts/performance.md#efficient-algorithms Walks path components and followed link spellings without listing or reading directory contents.
 * @evidence contracts/performance.md#reuse-equivalent-work Paths in one capture share observations of exact native components. Each call observes link topology afresh.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The local set and observation map live for one capture. The resulting paths transfer to the caller, with no open handles.
 */
export declare function pluginInputAliasEntries(inputs: readonly string[], options?: {
    endpoint?: "all" | "linked";
    rawEntry?: (entry: Buffer) => void;
    directory?: (target: string) => void;
}): string[];
