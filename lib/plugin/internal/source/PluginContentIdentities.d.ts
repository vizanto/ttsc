import fs from "node:fs";
import type { IPluginSourceListing } from "./IPluginSourceListing";
/**
 * Content identities a plugin load proves from metadata instead of bytes, kept
 * in the plugin cache root so they outlive the process that read them.
 *
 * WARNING (#1721, #1722, #1723): a warm plugin load must not pay for its
 * inputs' bytes. Before this owner existed, every launch, every `ttsx` process,
 * every `@ttsc/unplugin` worker and the build-environment worker re-read the
 * plugin module, the ttsc overlays, the whole GOROOT and the Go and JavaScript
 * runtimes, because each earlier fix (#1186, #1712) kept its reuse inside one
 * process. A process is not the unit of reuse: a CLI launch is one process. Any
 * new content identity on the load path belongs here, and a memo that only
 * lives in module state is not a fix for this class.
 *
 * A record pairs the digest of a selected population with the metadata
 * signature of that population, and is trusted only under the separable-stamp
 * rule settled by #1227 and #1344: every stamp must be strictly older than a
 * reference minted on the same device by this store's own write, so no later
 * write can share a recorded tick. References are minted on the cache root's
 * volume and on the system temporary directory's volume, which together hold
 * the project, its plugins and toolchain, and a system-installed runtime. A
 * record is written only when the signature observed before the content read
 * equals the one observed after it and both are separable. Reuse still assumes
 * the filesystem reports writes in its metadata (identity, size, modification
 * and change times); change time moves on every write and cannot be restored by
 * an ordinary process.
 *
 * Content is read when a device has no reference, a stamp is not separable, or
 * an observation or record cannot qualify. A package store path and a read-only
 * directory mode establish no authority over descendant contents.
 *
 * Records live in single-file cache parts (`SourceBuildCacheLayout`), so the
 * opportunistic collector ages them out and `ttsc clean` removes them. Their
 * identity includes the record format and the ttsc version, so a release that
 * changes a digest rule never reads another release's records.
 *
 * @evidence contracts/common.md#principled-implementation Metadata stands for recorded content only under the established separable-stamp rule, with before/after agreement around the content read; every unproved premise falls back to the content reader.
 * @evidence contracts/common.md#clear-and-simple-design One store owns opening, record identity, reuse and publication; callers supply only the population observation and the content reader they already own.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No path-only or process-permanent memo stands for content; unseparable or failed observations take the actual content read.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the regression this owner prevents, the separable-stamp premise, the fallback and the storage lifetime.
 * @evidence contracts/portability.md#os-neutral-implementation References are keyed by the native device that minted them and stamps are compared per device.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace groups operations; each member states its own work.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Members define the reuse identity and its validity.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Members define what they retain; the namespace holds no state.
 */
export declare namespace PluginContentIdentities {
    /**
     * One opened record store: the physical cache root, the clock references
     * available during its lifetime.
     *
     * @evidence contracts/common.md#principled-implementation The reference is minted by this store's own write before any observation it judges, so stamps strictly older than it cannot share a later write's tick.
     * @evidence contracts/common.md#clear-and-simple-design Root, references, listings and version travel together so every record of one load is judged against the state observed when the store opened and one product version.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The record stores observed state, not an expected digest.
     * @evidence contracts/common.md#meaningful-documentation Members document their provenance and lifetime.
     * @evidence contracts/portability.md#os-neutral-implementation The reference map is keyed by native device identifiers.
     * @evidenceExclude contracts/performance.md#efficient-algorithms A record type runs no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The type grants no reuse by itself; digest owns it.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The opener owns the store for one load or one build; at most two device references are retained.
     */
    interface Store {
        /** Physical cache root that holds the identity and answer parts. */
        readonly root: string;
        /**
         * Modification stamp of a probe written by this store, by device. A stamp
         * on a device absent here is never separable.
         */
        readonly references: ReadonlyMap<bigint, bigint>;
        /**
         * Devices on which this store's probe moved its directory's stamps, so a
         * directory's stamps there witness its entries (`IPluginSourceListing`).
         */
        readonly listings: ReadonlySet<bigint>;
        /** Ttsc package version entering every record identity. */
        readonly version: string;
        readonly nixStore?: {
            readonly root: string;
            readonly uid: bigint;
        };
    }
    /**
     * One population's metadata signature and whether every stamp in it is
     * separable from the store's reference.
     *
     * @evidence contracts/common.md#principled-implementation Signature and separability are observed together from the same metadata reading.
     * @evidence contracts/common.md#clear-and-simple-design Two fields carry exactly what digest compares and admits.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The signature is never treated as content; only the paired record digest is.
     * @evidence contracts/common.md#meaningful-documentation Members state their meaning.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The observer that builds it owns native metadata semantics.
     * @evidenceExclude contracts/performance.md#efficient-algorithms A record type runs no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The type grants no reuse by itself.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The caller owns its short lifetime.
     */
    interface Observation {
        /** Whether every stamp precedes the reference of its own device. */
        readonly separable: boolean;
        /** Metadata signature of the whole selected population. */
        readonly signature: string;
    }
    /**
     * Open the store under a plugin cache root and mint its cache-volume clock
     * reference, or return `undefined` when the root cannot hold records, so
     * callers read content as they did without one.
     *
     * The root follows the plugin cache policy (`resolveSourceBuildCachePaths`):
     * an explicit `cacheDir`, `TTSC_CACHE_DIR`, or the workspace-local default. A
     * default root is marked as selected before its first write, as every other
     * default writer does, so a later root search never mistakes the new payload
     * for an older orphan. One reference is minted in the root's identity
     * directory, and the store exists only when that write succeeds. A second
     * reference can come from a validated system temporary directory outside the
     * project, on a volume the cache root does not cover. The store attempts it
     * once, when a proof needs another device or a caller requests the reference
     * before compilation via {@link ensureTemporaryReference}.
     *
     * A root inside any of `sources` is refused before anything is written: the
     * build rejects such a cache (`SourcePluginAdmission`), and a record written
     * there would change the very source it describes.
     *
     * @param props.projectRoot Project whose cache root is selected.
     * @param props.cacheDir Explicit caller cache root, when one was given.
     * @param props.env Effective environment selecting `TTSC_CACHE_DIR`.
     * @param props.sources Plugin source directories the root must lie outside.
     * @evidence contracts/common.md#principled-implementation The root is marked before its first default write and an owned probe provides its reference. Cross-device proofs lazily mint a second reference with owned precedence and union listing semantics.
     * @evidence contracts/common.md#clear-and-simple-design Root selection and probe creation delegate to their existing owners.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No wall clock or historical stamp substitutes for the minted reference.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe root selection, marker ordering, the lazy probe and the undefined fallback.
     * @evidence contracts/portability.md#os-neutral-implementation Native paths and device identities carry filesystem semantics. Environment names use the shared reader.
     * @evidence contracts/performance.md#efficient-algorithms Opening mints one owned probe and reads no plugin source. The optional second attempt validates the temporary root, its device and directory owner before it writes.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each load needs a freshly minted reference; reusing an older one would defeat the separation premise.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Each probe is removed in its owner's finally and the empty per-user temporary directory remains stable across loads. The store retains at most two device references. The private WeakMap entry drops with the store.
     */
    function open(props: {
        projectRoot: string;
        cacheDir?: string;
        env: NodeJS.ProcessEnv;
        sources?: readonly string[];
    }): Store | undefined;
    /**
     * Explicitly mint the store's temporary-volume clock reference now, at most
     * once per store.
     *
     * Callers that snapshot `store.references` before a compile to prove later
     * post-compile or parked traces (`RuntimeBuildInputs`) call this before the
     * compile starts so any cross-volume reference predates the compile.
     *
     * @param store The opened store, if any.
     * @evidence contracts/common.md#principled-implementation Forces the store's own temporary-volume probe ahead of a bracketed compile without minting a second probe when already minted.
     * @evidence contracts/common.md#clear-and-simple-design One explicit entry point triggers the store's lazy temporaryReference closure without exposing internal mutable maps.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Mints a real probe through temporaryReference rather than synthesizing a timestamp or reusing a past store's probe.
     * @evidence contracts/common.md#meaningful-documentation States why pre-compile callers invoke this explicitly and its at-most-once semantics.
     * @evidence contracts/portability.md#os-neutral-implementation Delegates directly to the store's native temporaryReference probe.
     * @evidence contracts/performance.md#efficient-algorithms Constant-time WeakMap lookup plus at most one temporary-volume probe per store; no-op on subsequent calls.
     * @evidence contracts/performance.md#reuse-equivalent-work Idempotent per store; once minted, subsequent calls and cross-device lookups reuse that store's reference.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Retains no additional state beyond the store's WeakMap entry, which releases when the store is dropped.
     */
    function ensureTemporaryReference(store: Store | undefined): void;
    /**
     * The store when its root lies outside every one of `sources`, otherwise
     * `undefined`. A loader opens its store before descriptor evaluation names
     * the plugin sources, then narrows it here before any source is proven, so a
     * misplaced cache, which the build rejects, never receives records inside a
     * user's source tree.
     *
     * @param store The opened store, if any.
     * @param sources Plugin source directories the root must lie outside.
     * @evidence contracts/common.md#principled-implementation The build's own containment predicate (`pluginSourceCovers`) decides, so a root below a pruned directory is admitted exactly as the build admits it.
     * @evidence contracts/common.md#clear-and-simple-design One predicate shared by open and late narrowing.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A covered root withdraws persistence rather than writing into a source.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains the two-phase opening.
     * @evidence contracts/portability.md#os-neutral-implementation Containment uses native path grammar.
     * @evidence contracts/performance.md#efficient-algorithms One relative-path check per source.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A predicate over current arguments.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    function outside(store: Store | undefined, sources: readonly string[]): Store | undefined;
    /**
     * The digest of one population: the recorded one while its metadata still
     * holds and is separable, otherwise a fresh content reading, recorded when
     * its metadata held still and separable around the read.
     *
     * A population whose selection would include the store's own root is never
     * recorded, since writing a record would change what it describes; a root
     * below a pruned directory such as `node_modules` is outside every
     * selection.
     *
     * @param store The opened store, or `undefined` to read content only.
     * @param kind Population family; records of different families never mix.
     * @param subject Absolute population path identifying the record.
     * @param observe Current signature of the population against references,
     *   given the listing the record holds, if any; an observer that lists its
     *   population returns the listing for the record.
     * @param read The owning content reader; its result is the digest.
     * @evidence contracts/common.md#principled-implementation A record is used only when the current separable signature equals the recorded one; publication requires equal separable signatures before and after the actual content read. A recorded listing only shortens how the observer reaches the current signature.
     * @evidence contracts/common.md#clear-and-simple-design The caller keeps population selection and content hashing; this function owns lookup, reuse and publication in one place.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Corrupt or foreign records and unseparable observations cause the real read.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the reuse condition, and the self-containment exclusion; parameters describe their roles.
     * @evidence contracts/portability.md#os-neutral-implementation Separability is the observer's per-device judgement; record files use native path joins and atomic same-directory replacement.
     * @evidence contracts/performance.md#efficient-algorithms A hit uses one population observation. A qualified listing lets the observer check its recorded members without enumerating their directories. A miss adds the content read and checks again only when the initial observation was separable. Record identity hashes fixed framing text.
     * @evidence contracts/performance.md#reuse-equivalent-work Processes share a digest only for the same family, subject, version and current separable signature that the producing read was bracketed by, and an observer's listing with it.
     * @evidence contracts/performance.md#bound-retention-and-release-resources One small file per subject is published atomically and aged out by the single-file collector; hits refresh its use time, or rewrite it once with the listing their walk read; nothing is retained in memory.
     */
    function digest(store: Store | undefined, kind: string, subject: string, observe: (references: ReadonlyMap<bigint, bigint>, listing?: IPluginSourceListing) => (Observation & {
        readonly listing?: IPluginSourceListing;
    }) | undefined, read: () => string): string;
    /**
     * The `pluginSourceDigest` of a plugin source directory, proven from the
     * metadata of exactly the files that digest reads.
     *
     * The record keeps the population's listing (`IPluginSourceListing`), so a
     * later proof states its directories' stamps instead of enumerating them: a
     * source tree of thousands of files took seconds to enumerate on every plugin
     * load and a single metadata pass to replay (samchon/ttsc#1852).
     *
     * @param store The opened store, or `undefined` to read content only.
     * @param directory The source directory.
     * @evidence contracts/common.md#principled-implementation The signature walks, or replays a recorded listing of, the same `collectPluginSourceFiles` population the digest reads, with the capability cache's separable-stamp evidence; additions, removals and renames change that population and the stamps of the directory they happen in.
     * @evidence contracts/common.md#clear-and-simple-design Selection and hashing remain with their owners; this adapter only names the family and subject and supplies the store's evidence.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Links and unreadable files fail as the content reader would; no metadata stands for a file the digest does not read, and a directory whose stamps moved is listed again.
     * @evidence contracts/common.md#meaningful-documentation Native prose names the shared population and the listing kept with it.
     * @evidence contracts/portability.md#os-neutral-implementation Native lstat device/inode/link/mode/size/stamps form each file's and directory's signature; directory stamps witness entries only on a device the store saw move them.
     * @evidence contracts/performance.md#efficient-algorithms A hit with a held listing stats D directories and F files without listing or reading. A miss reads B bytes from a fresh walk. On a separable miss the final metadata pass replays a listing gathered in this call while its stamps hold. A listing borrowed from disk requires a fresh walk for publication.
     * @evidence contracts/performance.md#reuse-equivalent-work Loads in any process share a directory digest while its separable signature holds, and its listing while its directories' stamps do.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Storage belongs to digest.
     */
    function sourceDirectory(store: Store | undefined, directory: string): string;
    /**
     * One regular file's metadata signature, following links, and whether its
     * stamp is separable; `undefined` when it cannot be stated.
     *
     * @param references The store's device references.
     * @param file The file, normally already resolved to its physical path.
     * @param separateChangeTime Also require the change stamp to precede the
     *   reference for selected runtime source-content reuse.
     * @evidence contracts/common.md#principled-implementation Device, inode, mode, size and both stamps move on replacement or write; separability requires a same-device reference strictly newer than the modification stamp and, when requested, the change stamp.
     * @evidence contracts/common.md#clear-and-simple-design One stat produces both fields used by digest.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A non-regular or unreadable file yields no observation, so the content reader decides.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the following-link semantics and undefined meaning.
     * @evidence contracts/portability.md#os-neutral-implementation Node bigint stat supplies native identity and nanosecond stamps.
     * @evidence contracts/performance.md#efficient-algorithms One native stat and fixed numeric formatting.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This is a fresh observation.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    function fileObservation(references: ReadonlyMap<bigint, bigint>, file: string, separateChangeTime?: boolean): Observation | undefined;
    /**
     * The observation {@link fileObservation} makes, from metadata the caller
     * already read; `undefined` when it does not describe a regular file.
     *
     * A caller that needs a file's metadata for another decision, such as whether
     * the entry is a link, states the observation from that same reading instead
     * of asking the filesystem twice.
     *
     * @param references The store's device references.
     * @param stats Metadata of the file, following links.
     * @param separateChangeTime Also require the change stamp to precede the
     *   reference.
     * @evidence contracts/common.md#principled-implementation The signature and separability are functions of one metadata reading, so a caller's reading and this observation cannot describe different states of the file.
     * @evidence contracts/common.md#clear-and-simple-design fileObservation delegates here; the signature has one definition.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A non-regular entry yields no observation, so the content reader decides.
     * @evidence contracts/common.md#meaningful-documentation Native prose states why a caller supplies its own reading and the undefined meaning.
     * @evidence contracts/portability.md#os-neutral-implementation Node bigint metadata supplies native identity and nanosecond stamps.
     * @evidence contracts/performance.md#efficient-algorithms Fixed numeric formatting of one reading; no filesystem request.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A projection of supplied metadata.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    function statObservation(references: ReadonlyMap<bigint, bigint>, stats: fs.BigIntStats, separateChangeTime?: boolean): Observation | undefined;
    /**
     * Where a record of `kind` about `subject` lives in the store, for an owner
     * that keeps its own record shape beside the digest records.
     *
     * The location carries the record format, the ttsc version, the family and
     * the subject, so families and releases never read each other's files, and it
     * lies in the collected identity directory with every other record.
     *
     * @param store The opened store.
     * @param kind Record family; it must differ from every digest family.
     * @param subject Absolute path the record describes.
     * @evidence contracts/common.md#principled-implementation One keyed location per family and subject, shared with digest records, keeps every identity record under the same collection and cleaning policy.
     * @evidence contracts/common.md#clear-and-simple-design The private locator is exposed unchanged rather than duplicated by a second owner.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The family name separates record shapes; no shape is guessed from a file's content.
     * @evidence contracts/common.md#meaningful-documentation Native prose states what the location encodes and who collects it.
     * @evidence contracts/portability.md#os-neutral-implementation Native path joins under the store's physical root.
     * @evidence contracts/performance.md#efficient-algorithms One hash of fixed framing text.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A pure function of its arguments.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    function recordLocation(store: Store, kind: string, subject: string): string;
    /**
     * Whether a stamp is strictly older than the reference its device minted.
     *
     * @param references The store's device references.
     * @param stats Observed metadata.
     * @param separateChangeTime Whether both modification and change ticks must
     *   have ended.
     * @evidence contracts/common.md#principled-implementation A strictly newer same-device reference separates the modification tick and, when requested, the change tick; restoring an old mtime cannot separate a fresh ctime.
     * @evidence contracts/common.md#clear-and-simple-design One lookup supplies the reference for the requested stamp comparisons.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A missing reference is never replaced by wall time.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the strict ordering.
     * @evidence contracts/portability.md#os-neutral-implementation References are matched by native device identifier.
     * @evidence contracts/performance.md#efficient-algorithms One map lookup and at most two bigint comparisons.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A scalar predicate.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    function separable(references: ReadonlyMap<bigint, bigint>, stats: fs.BigIntStats, separateChangeTime?: boolean): boolean;
    /**
     * A clock reference minted by a write of the cache's own: the modification
     * stamp a fresh probe file got in `directory`, by the device that reported
     * it.
     *
     * A stamp strictly older than the same device's fresh reference satisfies the
     * separation policy. Reuse still assumes the filesystem's reported metadata
     * reflects writes; the comparison cannot certify arbitrary timestamp
     * restoration or future clock behavior. The probe is the cache's own file,
     * named for this call, and removal is attempted at once, so concurrent
     * readers never lend each other a reference. A failed write, or a population
     * on another device, leaves nothing separable, and the proof reads the
     * files.
     *
     * @param directory Cache-owned directory the probe is written in.
     * @evidence contracts/common.md#principled-implementation A unique freshly-written file supplies its native device/mtime reference; acquisition failure clears the witness, and observers require a matching device and strictly older reported stamp under the metadata policy.
     * @evidence contracts/common.md#clear-and-simple-design The function returns only device-to-stamp evidence and owns its transient probe from creation through cleanup.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Random probe identity avoids borrowing a concurrent call's witness; failed acquisition does not substitute wall-clock guesses for device evidence.
     * @evidence contracts/common.md#meaningful-documentation Native JSDoc explains ended ticks, cross-device refusal and probe lifetime in separate paragraphs; tag separation follows the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Native joins and bigint lstat use the actual filesystem's device/stamp values; no fixed timestamp precision or OS-specific temp path is assumed.
     * @evidence contracts/performance.md#efficient-algorithms Probe path/UUID/hrtime text construction and mkdir/write/lstat/removal queries produce a witness without reading any population bytes.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each proof needs a fresh clock reference; sharing an earlier probe would defeat the rollback/separation premise.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The unique call-owned probe is removed in finally even after acquisition failure; removal is best effort and the returned map contains at most its single observed device.
     */
    function mintReference(directory: string): ReadonlyMap<bigint, bigint>;
    /**
     * Wait until a file the caller just wrote is separable from a clock reference
     * minted after it: until a fresh probe in `directory` reports a modification
     * stamp strictly newer than both of the file's stamps.
     *
     * A proof refuses an input whose stamps share the tick of the reference it is
     * judged by, since a write in that tick could follow the reference. A writer
     * whose own input is proven right after the write, such as the kept config a
     * `ttsx` build reads, would refuse it on every filesystem whose metadata
     * clock is coarser than the time between the write and the build's reference:
     * about fifteen milliseconds on Windows. Waiting for the tick to end lets the
     * build that reads the file be stored or adopted. The wait gives up after
     * `limit` milliseconds, leaving the file unseparated: a clock coarser than
     * that, such as FAT's two seconds, costs the wait as well as the store it
     * cost before. It gives up at once when no probe can be minted on the file's
     * device.
     *
     * @param file The file the caller wrote.
     * @param directory A cache-owned directory on the file's device for the
     *   probe.
     * @param limit The most milliseconds to wait.
     * @returns Whether the file is separable from the last probe.
     * @evidence contracts/common.md#principled-implementation The predicate is the same strict separation (`separable`, both stamps) every bracketed proof applies, against a real probe minted after the write; the loop ends when that holds or the bound passes.
     * @evidence contracts/common.md#clear-and-simple-design One loop composes the existing probe and predicate with the shared blocking wait; callers name only the file, the probe directory and an optional bound.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No stamp is rewritten and no wall time stands in for a reference: only a probe the device stamped decides.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the refused tick, the writer that meets it and the bound.
     * @evidence contracts/portability.md#os-neutral-implementation The condition reads the device's own stamps, so a fine-grained clock settles at once and a coarse one after its tick, with no platform branch.
     * @evidence contracts/performance.md#efficient-algorithms One lstat and one probe per attempt, with a one-millisecond sleep between attempts, so the wait is about one metadata tick.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each attempt needs a probe newer than the last; an earlier one cannot separate the write.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Each probe is removed at once by `mint`; the wait is bounded by `limit` and sets held termination listeners aside while it sleeps.
     */
    function settle(file: string, directory: string, limit?: number): boolean;
    /**
     * The references of a project outside any store: the system temporary
     * directory's device and, when the project lies on another one, the device of
     * its installation's private directory.
     *
     * @param projectRoot Project whose device and installation are selected.
     * @evidence contracts/common.md#principled-implementation A probe's own stamp is the only reference minted, on the device that reported it; the installation is probed only when the temporary directory's device does not cover the project.
     * @evidence contracts/common.md#clear-and-simple-design The store's temporary selection and minting are composed; consumers outside the package reach them through projectClockReferences.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts An unreadable project or a refused directory yields no reference rather than a process timestamp.
     * @evidence contracts/common.md#meaningful-documentation The comment states both devices and their order.
     * @evidence contracts/portability.md#os-neutral-implementation Native device numbers select the second probe without an OS branch.
     * @evidence contracts/performance.md#efficient-algorithms At most two probe writes and a constant number of metadata calls.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A reference older than the caller's previous proof would not qualify its stamps.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Each probe is removed at once and the map is the caller's.
     */
    function projectReferences(projectRoot: string): ReadonlyMap<bigint, bigint>;
    /**
     * One plugin source file's metadata signature, and whether its stamp is
     * separable from `references`, for `pluginSourceFilesSignature`.
     *
     * The files the digest reads are regular files (`collectPluginSourceFiles`),
     * so these fields are the observer's metadata signature. Native metadata
     * reflecting a write/replacement is a reuse premise; the signature is not
     * itself a content hash or proof against arbitrary timestamp restoration.
     *
     * @param references The clock references minted for this proof.
     * @evidence contracts/common.md#principled-implementation lstat device/inode/link/mode/size/timestamps form the regular-file metadata signature; strict mtime-before-reference marks separation for a matching device under the native metadata policy, without observing content.
     * @evidence contracts/common.md#clear-and-simple-design A closure carries one proof's device references and maps each requested file to signature/separation together.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unreadable files return no witness, and unmatched device or same/newer stamps cannot authorize digest reuse.
     * @evidence contracts/common.md#meaningful-documentation Native JSDoc states the regular-file premise and reference origin, with separate acknowledgment prose following the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Metadata comes from native bigint lstat and actual device IDs; separators join numeric fields only and no host path is manually parsed.
     * @evidence contracts/performance.md#efficient-algorithms Each invocation performs native path/lstat work and formats seven bigint fields without reading content.
     * @evidence contracts/performance.md#reuse-equivalent-work The closure reuses one reference map across files in the same proof, while each file's current metadata is read anew.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The closure retains the supplied reference map until its consumer releases it; no file handle or global population is retained.
     */
    function sourceEvidence(references: ReadonlyMap<bigint, bigint>): (file: string) => {
        separable: boolean;
        signature: string;
    } | undefined;
}
