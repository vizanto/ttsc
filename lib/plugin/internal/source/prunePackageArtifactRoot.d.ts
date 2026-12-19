/**
 * Reclaim a default-owned package artifact population after size or idle age.
 *
 * The entire base and overlay share an eviction generation. A Go-cache
 * maintenance intent excludes cooperating builders while the native guard
 * reader retains unknown process-tree outcomes. Explicit cache roots are never
 * passed here. Metadata accounting is bounded and cannot establish a hard disk
 * ceiling while another process writes or a protected generation remains.
 *
 * @evidence contracts/common.md#principled-implementation The same maintenance and native-guard gates used by the owning Go cache precede deletion of the sibling artifact population.
 * @evidence contracts/common.md#clear-and-simple-design One idle/size decision reclaims a complete base-and-overlay generation, leaving future builds to prepare a fresh root.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unknown files, aliases and unresolved native owners refuse reclamation rather than being silently ignored.
 * @evidence contracts/common.md#meaningful-documentation The comment states whole-generation eviction and its concurrency and accounting limits.
 * @evidence contracts/portability.md#os-neutral-implementation Native path, directory and metadata APIs inspect ordinary entries on Windows and POSIX.
 * @evidence contracts/performance.md#efficient-algorithms A bounded metadata walk visits at most 100000 entries and six directory levels; it reads no body bytes.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This routine decides deletion from mutable ownership and filesystem state, not reusable compilation identity.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Sixteen GiB or 30 idle days triggers best-effort generation removal; active/unknown owners, locked files and errors can defer reclamation without a hard ceiling.
 */
export declare function prunePackageArtifactRoot(goBuildRoot: string, artifactRoot: string, now?: number): void;
