import { PluginBuildEnvironmentWitness } from "./PluginBuildEnvironmentWitness";
/**
 * Keep an external workspace GOENV observation under a path that survives
 * scratch cleanup. The first external native prefix anchors the remaining
 * spelling, so later links and parent components remain part of the lookup.
 *
 * @evidence contracts/common.md#principled-implementation The observation is moved only if the original and surviving lookups have the same signature; a disagreement refuses authority. Scratch-owned settings stay with their source and scratch owner.
 * @evidence contracts/common.md#clear-and-simple-design Reuses the native witness signature and the same cwd addressing as the Go environment reader.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Does not collapse POSIX parent components or substitute a lossy physical spelling.
 * @evidence contracts/common.md#meaningful-documentation Explains the survival boundary and which spelling is kept.
 * @evidence contracts/portability.md#os-neutral-implementation Uses native path identity for the existing prefix and preserves remaining POSIX path bytes, including for missing leaves.
 * @evidence contracts/performance.md#efficient-algorithms An explicit relative setting identifies one key. A relative default selects observed native paths under scratch, with a prefix walk and one metadata comparison per translated key.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The projection uses current scratch metadata for each observation.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Updates the caller's proof without retaining a path, descriptor or task.
 */
export declare function projectWorkspaceGoEnvironmentFile(directory: string, env: NodeJS.ProcessEnv, evidence: PluginBuildEnvironmentWitness.Record): PluginBuildEnvironmentWitness.Record;
