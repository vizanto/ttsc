/**
 * Qualify a complete runtime run before moving or deleting its tree. A project
 * may have appeared below the recorded run. The compiler can also have copied
 * an imported JSON project marker into its own output. Such a marker requires
 * the original emit's provenance and matching current file bytes.
 *
 * @evidence contracts/common.md#principled-implementation The current run guard establishes its native identity and selected roots. Its tree scan refuses unrelated project markers and checks the observed source and output bytes for compiler-owned markers.
 * @evidence contracts/common.md#clear-and-simple-design One run-tree classification serves cleanup and replacement. Absent runs can still be claimed and explicit storage uses the caller's authority.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts An unknown emit, unproved copy, aliased marker or unreadable tree cannot authorize recursive removal.
 * @evidence contracts/common.md#meaningful-documentation Describes why a marker within a legitimate emit can occur and the proof needed for it.
 * @evidence contracts/portability.md#os-neutral-implementation Native directory entries distinguish traversal from links. Absolute emit and source paths use native components.
 * @evidence contracts/performance.md#efficient-algorithms Explicit storage costs no scan. A system mutation walks the run once, reads each consulted provenance record once, and compares only the bytes of its actual marker pairs.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each mutation needs current physical ownership and marker bytes.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The traversal and provenance records live only within one check and acquire no retained handles.
 */
export declare function systemRuntimeRunTree(run: string, canChange?: (directory: string) => boolean): "ordinary" | "emitted-marker" | "protected";
