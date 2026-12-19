import type { FilesystemPathIdentityContext } from "./FilesystemPathIdentityContext";
import type { FilesystemPathIdentityOperations } from "./FilesystemPathIdentityOperations";
/**
 * Create one filesystem-identity resolver for a filesystem transaction.
 *
 * Successfully observed prefixes use their physical spelling. An unresolved
 * suffix preserves spelling under sensitive or unknown policy; observed
 * insensitivity permits ASCII case folding. In best-effort mode that suffix can
 * include unreadable existing entries, so it is not proof of absence.
 *
 * Cached observations agree for the same queried key, not an atomic view of the
 * whole filesystem. An unavailable read-only case probe reports unknown and
 * preserves unresolved suffix spelling; only observed insensitivity permits
 * folding.
 *
 * @evidence contracts/common.md#principled-implementation Successful realpath observations establish physical prefixes; unresolved segments fold only under observed insensitivity, while sensitive or unknown ancestors preserve spelling. Best-effort unavailability does not establish absence or complete alias resolution, and unknown policy is not replaced with an OS-default equivalence assumption.
 * @evidence contracts/common.md#clear-and-simple-design A transaction owns resolution and four memoized observation maps; native case probing, lexical normalization and key construction are separate helpers with one identity policy shared by all callers.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Supported injected operations replace no foreign methods; strict unexpected realpath failures propagate. Best-effort realpath is explicit, while unavailable case evidence remains unknown rather than a fabricated OS-default capability.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain missing-suffix semantics, per-key rather than atomic consistency and unknown case evidence; helpers document native probing premises, with separate tag paragraphs.
 * @evidence contracts/portability.md#os-neutral-implementation Native realpath, alternate-name observations and read-only Windows fsutil obtain actual case evidence; native path APIs separate Windows and POSIX syntax. OS names select syntax or probe mechanisms, never an unmeasured directory policy.
 * @evidence contracts/performance.md#efficient-algorithms Resolve, lexicalKey and case queries normalize their input once before the shared identity lookup. On a miss, physical resolution visits missing ancestors and only rebuilds the path if it has an unresolved suffix. Lexical keys memoize each normalized directory prefix per transaction, so sibling paths fold only their basename instead of re-walking every ancestor segment. Lexical relations walk components. Default case probes enumerate uncapped immediate entries and inspect folded-name text until the first conclusive alternate. A rejected alternate is conclusive only when its original still exists. Darwin can walk same-device ancestors, while Windows can launch synchronous directory and volume queries. Work includes path and output lengths and native metadata and process costs.
 * @evidence contracts/performance.md#reuse-equivalent-work Each transaction memoizes resolved paths, lexical key prefixes, realpath success or permitted-unavailable observations and case answers by their native keys; repeated questions reuse observations only within that unit of work, not across later filesystem generations. Best-effort cached unavailability is not an absence certificate.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Context-owned maps grow with queried paths and visited ancestors without internal eviction; reclamation requires the caller to release references to the context and its returned methods. Entry snapshots, decoded query text and synchronous fsutil results are transient rather than retained observers; no descriptor or child handle is held between completed observations. A Windows query supplies no explicit timeout, so active synchronous work has no deadline here. This boundary imposes no query-population quota or explicit dispose operation.
 */
export declare function createFilesystemPathIdentityContext(operations?: Partial<FilesystemPathIdentityOperations>): FilesystemPathIdentityContext;
