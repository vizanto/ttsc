import type fs from "node:fs";
import type { ITtscCompilerTransformation } from "../../../structures/ITtscCompilerTransformation";
/**
 * Replay the compiler's accessible child-name observation. Regular files and
 * directories are recorded separately; links are classified by their targets.
 * Inaccessible links contribute no entries. A directory read failure returns
 * undefined, which replay treats as the compiler's empty view.
 *
 * Names use UTF-8 byte ordering, matching Go's directory enumeration rather
 * than JavaScript's UTF-16 ordering for supplementary Unicode characters. The
 * supplied filesystem selects the path grammar used for linked children.
 *
 * @evidence contracts/common.md#principled-implementation Native entry kinds and followed link targets produce the compiler's separate directory and regular-file lists, with Go-compatible UTF-8 ordering and failed-read semantics.
 * @evidence contracts/common.md#clear-and-simple-design One observer serves compiler trace capture, runtime replay and bundler watch baselines.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Inaccessible links and unsupported entry kinds remain omitted according to the compiler operation rather than inferred from names or replaced by fabricated membership.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs specify link following, failure semantics, ordering and supplied path grammar, with prose separated from acknowledgment tags as the documentation guidance requires.
 * @evidence contracts/portability.md#os-neutral-implementation Native kinds come from the supplied readdir and following stat operations; the supplied platform chooses win32 or posix child joining without guessing filesystem case policy from the OS.
 * @evidence contracts/performance.md#efficient-algorithms One enumeration examines E entries and follows only links through native child resolution. Each selected name is UTF-8 encoded once; encoding and retained buffers scale with total name bytes, while two sorts perform O(E log E) comparisons whose cost follows the compared byte prefixes. Temporary arrays grow with selected names and no source content is read.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This observes current directory membership once; graph and baseline owners establish whether their captured result can be shared across requests.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Entry lists and sort buffers are observation-local and the synchronous operations retain no descriptor, watcher or task.
 */
export declare function listCompilerEntries(directory: string, filesystem?: {
    platform?: NodeJS.Platform;
    readdir(file: string): fs.Dirent[];
    stat(file: string): fs.Stats;
}): ITtscCompilerTransformation.IInputObservation["accessibleEntries"];
