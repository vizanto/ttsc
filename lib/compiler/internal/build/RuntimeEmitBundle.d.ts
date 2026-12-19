/**
 * Run-owned completed emit bytes with an in-memory range index. Admitting an
 * artifact validates every byte through bounded buffers, and every read
 * verifies the range it returns; reading one module retains no other output's
 * body. A run owns its artifact independently of persistent cache collection.
 * The artifact is immutable until that run is released.
 *
 * @evidence contracts/common.md#principled-implementation A checksummed normalized range index covers the complete bounded body without gaps; each output hash is verified when the artifact is admitted whole and again when read, and an index-only opener serves readers that read through those verified reads alone.
 * @evidence contracts/common.md#clear-and-simple-design One owner handles private byte storage; producer admission and source ownership remain with their existing owners.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing names never adopt authored bytes. Outputs requiring native map lookup or colliding with the private artifact retain physical restoration.
 * @evidence contracts/common.md#meaningful-documentation The prose states run ownership, immutable storage, complete validation and body retention policy.
 * @evidence contracts/portability.md#os-neutral-implementation Native path grammar and file identity reject escapes and artifact aliases without inferring case policy from OS names.
 * @evidence contracts/performance.md#efficient-algorithms Writing and full validation visit B body bytes and N names; retained state scales with the index, and a read allocates only its requested output.
 * @evidence contracts/performance.md#reuse-equivalent-work One immutable run artifact supplies its complete admitted generation; independent run storage survives persistent cache collection.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Artifacts are capped at 128 MiB; readers retain coordinates, sizes, hashes and, once an output is read, one descriptor per artifact until release() or process exit; validation uses a 64 KiB buffer and closes its own descriptor in finally.
 */
export declare class RuntimeEmitBundle {
    private readonly dataOffset;
    /** Private runtime artifact; native aliases require physical restoration. */
    static readonly filename = ".ttsc-completed-emit";
    private static readonly magic;
    private static readonly maxBytes;
    /** Physical private root represented by the relative output coordinates. */
    readonly root: string;
    /** The root's spelling followed by a separator, for {@link locate}. */
    private readonly prefix;
    private readonly ranges;
    /** Physical spellings of the parent directories reads have named. */
    private readonly parents;
    /** Descriptor serving reads, opened by the first one and kept for the rest. */
    private descriptor;
    /** Artifacts holding an open descriptor, for {@link release}. */
    private static readonly reading;
    /** Retain only the validated index and immutable artifact boundaries. */
    private constructor();
    /**
     * Write one run-owned artifact, or return false to restore ordinary files.
     * Noncanonical or external source-map references need native file lookup;
     * their completed build remains reusable through physical restoration.
     *
     * @evidence contracts/common.md#principled-implementation Validated encoded inputs become contiguous raw ranges with individual hashes and a checksummed index. Native top-component identity detects artifact-name collisions before directory creation.
     * @evidence contracts/common.md#clear-and-simple-design The boolean selects representation only; the cache owner keeps admission, producer execution and physical restoration policy.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Only exact recorded sibling map references use virtual lookup; other references retain native semantics without guessed case folding or filesystem fallback for JavaScript.
     * @evidence contracts/common.md#meaningful-documentation The prose specifies the physical fallback, run ownership and unchanged completed-build reuse.
     * @evidence contracts/portability.md#os-neutral-implementation Native lstat compares artifact device/inode against each first component; native directory and exclusive file operations preserve actual alias policy.
     * @evidence contracts/performance.md#efficient-algorithms Validation, hashing and writing scale with input bytes and names; one directory operation per distinct parent precedes sequential body writes, and only one decoded output buffer is needed at a time.
     * @evidence contracts/performance.md#reuse-equivalent-work Representation refusal still permits the caller to reuse the admitted complete emit as ordinary files.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The caller owns run storage. Finally attempts closure and removes incomplete owned artifacts, including after a failed close; close/removal errors propagate and may retain resources. Total file bytes are capped before creation.
     */
    static write(root: string, outputs: [string, string][]): boolean;
    /**
     * Write a completed emit's outputs and its owner's annex as one persistent
     * document in this artifact's format, at `file`, which must not exist.
     *
     * WARNING (samchon/ttsc#1852): a persistent document holds raw bytes in the
     * run artifact's own layout, never encoded text. The earlier document was
     * JSON carrying every output as base64 inside a second JSON string, so each
     * warm start parsed the whole document twice and decoded every output three
     * times before writing the same bytes back out: seconds per project for
     * documents of tens of megabytes, and a third more disk. A document in this
     * layout is restored by one file copy.
     *
     * @param file Absolute path of the document to create.
     * @param outputs Relative output coordinates and their exact bytes.
     * @param annex Owner text stored beside the index under its own checksum,
     *   such as the checksum of the record these outputs belong to.
     * @evidence contracts/common.md#principled-implementation The document is the artifact itself: a checksummed range index, a checksummed annex and contiguous raw bodies whose hashes the index carries, so restoring it changes no byte.
     * @evidence contracts/common.md#clear-and-simple-design One layout serves persistent and run-owned storage; the cache owner keeps keying, admission and publication.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Invalid or duplicate coordinates throw before anything is created, and an existing path is never replaced.
     * @evidence contracts/common.md#meaningful-documentation The prose states the layout, the regression it prevents and each parameter's role.
     * @evidence contracts/portability.md#os-neutral-implementation Coordinates are validated native relative paths; one exclusive create and sequential writes use Node file semantics only.
     * @evidence contracts/performance.md#efficient-algorithms One hash pass over B body bytes and one sequential write; the index and annex are serialized once.
     * @evidence contracts/performance.md#reuse-equivalent-work A published document supplies every later run's artifact by copy, without re-encoding.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The descriptor is closed in finally and a document left incomplete is removed; the caller bounds total bytes before calling.
     */
    static archive(file: string, outputs: readonly [string, Buffer][], annex: string): void;
    /**
     * Read a persistent document's index and annex without reading its bodies.
     * Throws for anything that is not a complete, self-consistent document.
     *
     * @param file Absolute path of a document written by {@link archive}.
     * @evidence contracts/common.md#principled-implementation Regular-file kind, size, magic, both metadata checksums, unique validated coordinates and contiguous ranges covering the whole body are established before any field is returned; body hashes are checked by whichever reader takes the bytes.
     * @evidence contracts/common.md#clear-and-simple-design The lookup needs the annex to decide; reading bodies is left to the restore it then chooses.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A document without an annex, such as a bare run artifact, is refused rather than read as an empty one.
     * @evidence contracts/common.md#meaningful-documentation The prose states what is validated here and what remains for the byte reader.
     * @evidence contracts/portability.md#os-neutral-implementation Native lstat refuses links and the shared coordinate grammar refuses escapes.
     * @evidence contracts/performance.md#efficient-algorithms Reads the fixed prefix and the metadata section only, independent of body size.
     * @evidence contracts/performance.md#reuse-equivalent-work One inspection serves the lookup's validation and the chosen restore's eligibility.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The descriptor is closed in finally; the returned strings belong to the caller.
     */
    static inspect(file: string): {
        /** Owner text stored by {@link archive}. */
        annex: string;
        /** Whether a run may use the document as its artifact unchanged. */
        bundleable: boolean;
        /** Every stored relative output coordinate. */
        names: string[];
    };
    /**
     * Make a persistent document a run's own artifact in `root`: a hard link to
     * the immutable document, or a copy where links are refused. Returns false,
     * leaving nothing behind, when an output coordinate aliases the artifact's
     * name there; the caller then restores ordinary files.
     *
     * @param file A document {@link inspect} reported as bundleable.
     * @param root The run's empty private output directory.
     * @param names The document's output coordinates, from {@link inspect}.
     * @evidence contracts/common.md#principled-implementation The link names the document's immutable bytes and a copy is byte-identical, so the run artifact carries the document's index and hashes; native identity of the created file against each first output component detects a name collision before any reader trusts the layout.
     * @evidence contracts/common.md#clear-and-simple-design Placement rules are shared with write; only the byte source differs.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts An existing artifact is never replaced, and refusal removes the copy.
     * @evidence contracts/common.md#meaningful-documentation The prose states the copy, the refusal and the caller's fallback.
     * @evidence contracts/portability.md#os-neutral-implementation Exclusive native copy and lstat identity carry the host's alias rules; no case policy is assumed.
     * @evidence contracts/performance.md#efficient-algorithms One native link, or a copy of B bytes where links are refused, and one directory creation per distinct output parent; no body is decoded or hashed here.
     * @evidence contracts/performance.md#reuse-equivalent-work The run owns its copy, so collection of the document cannot remove an executing emit.
     * @evidence contracts/performance.md#bound-retention-and-release-resources No descriptor outlives the call; a refused copy is unlinked.
     */
    static restore(file: string, root: string, names: string[]): boolean;
    /**
     * Restore a persistent document as ordinary files below `root`, verifying
     * each body against its recorded hash, and append every file written to
     * `restored` as it is created so a failure can be cleaned up by the caller.
     *
     * @param file A document written by {@link archive}.
     * @param root The run's private output directory.
     * @param restored Receives each created path, in order.
     * @evidence contracts/common.md#principled-implementation Each range is read, hashed and compared with the index before it is written exclusively, so a damaged body never becomes an output.
     * @evidence contracts/common.md#clear-and-simple-design The physical representation reads the same document the bundled one copies.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts An existing file is never replaced and a mismatched body throws.
     * @evidence contracts/common.md#meaningful-documentation The prose states verification, exclusivity and the cleanup ledger.
     * @evidence contracts/portability.md#os-neutral-implementation Native joins place validated relative coordinates; directory creation is recursive and exclusive file creation refuses aliases.
     * @evidence contracts/performance.md#efficient-algorithms One read, hash and write per output; one output's bytes are held at a time.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each run needs its own files.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The descriptor is closed in finally; created files are the caller's from the moment they are listed.
     */
    static extract(file: string, root: string, restored: string[]): void;
    /**
     * Validate a population and build the document head: prefix and metadata.
     * `bundleable` is false when a JavaScript output names a source map that is
     * not its own recorded sibling, which needs native file lookup.
     */
    private static compose;
    /**
     * Create the artifact in `root`, from `fill` or by copying `source`, unless
     * an output's first component is the artifact itself under this host's alias
     * rules; then reserve each output's parent directory.
     *
     * Only a name starting with a dot can fold to the artifact's own, whose first
     * character has no other case or normalization form, and only a name with a
     * tilde can be a short-name alias of it. Those names alone are asked of the
     * filesystem, rather than every output of a large build.
     */
    private static place;
    /**
     * Read and validate the prefix and metadata of an open artifact of `size`
     * bytes: magic, both checksums, the coordinate grammar and contiguous ranges
     * covering exactly the body.
     */
    private static readIndex;
    /**
     * Validate complete run storage, returning undefined only for absence.
     *
     * @evidence contracts/common.md#principled-implementation Regular-file kind, size, magic, metadata checksum, unique native coordinates and contiguous ranges are validated before all output hashes are streamed and compared.
     * @evidence contracts/common.md#clear-and-simple-design One opener returns the index only after the complete artifact is admitted; no partial population escapes.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Corrupt, inaccessible or nonordinary storage throws; only ENOENT denotes an ordinary physical generation.
     * @evidence contracts/common.md#meaningful-documentation The prose distinguishes absence from validation failure and promises complete storage validation.
     * @evidence contracts/portability.md#os-neutral-implementation Native lstat rejects links and path grammar rejects absolute, parent, dot, null and drive-relative coordinates.
     * @evidence contracts/performance.md#efficient-algorithms Opening reads all B body bytes through one reusable 64 KiB buffer and parses N index entries; it retains no decoded body population.
     * @evidence contracts/performance.md#reuse-equivalent-work The returned index serves the same immutable run-owned artifact across module requests without retaining their text.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Finally attempts descriptor closure; a close failure propagates without certifying release. Bounded metadata and validation buffers are temporary, while only the range index belongs to the returned owner.
     */
    static open(root: string): RuntimeEmitBundle | undefined;
    /**
     * {@link open}, hashing every body only when `whole`. Without it the header,
     * the checksummed index and its contiguous ranges over exactly the body are
     * still validated.
     */
    private static opened;
    /**
     * {@link open} for the owners of one run, which ask about the same artifact
     * several times: whether a generation emitted anything, its inventory, and
     * its ownership index. The artifact is validated whole once per process and
     * file state; later calls return that index while the file keeps its
     * identity, size and stamps. Every read still verifies the hash of the range
     * it returns, so a body changed afterwards is never served
     * (samchon/ttsc#1852).
     *
     * @evidence contracts/common.md#principled-implementation The first call is a complete validation; reuse requires the same native identity, size and both stamps, and each read independently re-verifies its range hash and the file size.
     * @evidence contracts/common.md#clear-and-simple-design One memo serves the run's repeated queries; direct callers that must observe current validation keep using open.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Absence and invalid storage behave as in open; the memo never answers for a file whose metadata moved.
     * @evidence contracts/common.md#meaningful-documentation The prose states who calls it, the reuse condition and why serving stays safe.
     * @evidence contracts/portability.md#os-neutral-implementation Native bigint lstat supplies device, inode, size and nanosecond stamps.
     * @evidence contracts/performance.md#efficient-algorithms A repeated call costs one lstat instead of hashing every body.
     * @evidence contracts/performance.md#reuse-equivalent-work Callers in one process share one validated index per unchanged artifact.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The memo keeps one index per artifact opened in the process, without eviction; run artifacts are few per process.
     */
    static shared(root: string): RuntimeEmitBundle | undefined;
    /**
     * {@link shared} for a reader that reads bodies only through {@link read},
     * which verifies the hash of each range it returns: an ownership index, which
     * needs the inventory and the coordinates, and serves each output it is asked
     * for through that read. Hashing every body first proves nothing that reader
     * relies on, so an artifact this process has not admitted whole is opened by
     * its validated index alone. A run's launcher admits its artifact whole when
     * it restores it, and each process that serves the run then read every body
     * twice more, a tenth of a second of a warm run on a large project.
     *
     * @evidence contracts/common.md#principled-implementation The header, both checksums and contiguous ranges covering exactly the body are validated as by open; every body a reader receives is hash-verified by read, so no unverified byte is served.
     * @evidence contracts/common.md#clear-and-simple-design The same memo serves both openers, and a whole admission answers this one too; only the body pass differs.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Admission of a persistent document keeps open's complete validation; this opener never marks an artifact as validated whole, so shared still validates it before answering.
     * @evidence contracts/common.md#meaningful-documentation The prose names the reader it serves, why the body pass proves nothing for it, and where whole admission still happens.
     * @evidence contracts/portability.md#os-neutral-implementation Native bigint lstat supplies the same identity, size and stamps as shared.
     * @evidence contracts/performance.md#efficient-algorithms Opening reads the header and index only; the B body bytes are read and hashed range by range as outputs are served.
     * @evidence contracts/performance.md#reuse-equivalent-work A process reuses any index it opened for the unchanged artifact, whole or not.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The memo keeps one index per artifact opened in the process, as for shared; no body is retained.
     */
    static indexed(root: string): RuntimeEmitBundle | undefined;
    /**
     * The index this process opened for the artifact in `root` while its file
     * keeps the same identity, size and stamps, validated whole when `whole`.
     */
    private static known;
    /**
     * Artifacts this process opened, by path, with their metadata and whether
     * every body was validated.
     */
    private static readonly validated;
    /** Identity, size and both stamps of an artifact. */
    private static signature;
    /**
     * Relative JavaScript inventory in protocol order; it supplies no provenance.
     *
     * @evidence contracts/common.md#principled-implementation Only validated names with supported JavaScript suffixes enter the inventory.
     * @evidence contracts/common.md#clear-and-simple-design One projection serves inventory without recursive filesystem enumeration.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Names cannot establish which authored source produced an output.
     * @evidence contracts/common.md#meaningful-documentation The prose identifies relative protocol order and separate provenance authority.
     * @evidence contracts/portability.md#os-neutral-implementation Native separators become protocol slashes only in the returned inventory.
     * @evidence contracts/performance.md#efficient-algorithms Visits N names and sorts J JavaScript coordinates without body reads.
     * @evidence contracts/performance.md#reuse-equivalent-work The validated index supplies inventory for the immutable generation.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The returned array belongs to its caller and no query history is retained.
     */
    outputs(): string[];
    /**
     * Resolve a private output coordinate through its native parent when needed.
     * This establishes containment only; inventory and provenance remain
     * separate.
     *
     * @evidence contracts/common.md#principled-implementation A normalized descendant must reconstruct the exact absolute spelling; otherwise native parent realpath supplies a second containment check without following the virtual output leaf.
     * @evidence contracts/common.md#clear-and-simple-design One coordinate owner serves reads and provenance validation with the same native alias rules.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A case-folded relative path alone cannot establish containment, and a contained coordinate supplies no output membership or source ownership.
     * @evidence contracts/common.md#meaningful-documentation The prose distinguishes private containment, native parent resolution and independent ownership.
     * @evidence contracts/portability.md#os-neutral-implementation Exact path reconstruction rejects distinct native siblings even when Node relative-path comparison folds case; parent realpath admits actual directory aliases without OS-name dispatch.
     * @evidence contracts/performance.md#efficient-algorithms Canonical descendants require only path operations; other spellings attempt one parent realpath and repeat the bounded path check.
     * @evidence contracts/performance.md#reuse-equivalent-work The immutable physical root serves all coordinates without caching mutable alias observations.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Each call returns its coordinate and retains no native handle or alias history.
     */
    resolve(file: string): string | null;
    /**
     * {@link resolve}, with the coordinate's name relative to the root. A
     * normalized spelling below the root's own spelling is its name by
     * construction, which every module read asks for; any other spelling takes
     * the native containment check. The name is never empty and never leaves the
     * root.
     *
     * @evidence contracts/common.md#principled-implementation The name is the suffix of a normalized spelling below the root's own spelling, or the relative path the native containment check validated; both identify the same coordinate resolve returns.
     * @evidence contracts/common.md#clear-and-simple-design resolve and read share this one coordinate owner, and callers that need the name take it here instead of deriving it again.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A coordinate outside the root returns null; the name grants no inventory membership or source ownership.
     * @evidence contracts/common.md#meaningful-documentation The prose states both routes to the name and its containment guarantee.
     * @evidence contracts/portability.md#os-neutral-implementation The same native parent resolution and exact reconstruction as resolve apply, with no OS-name dispatch.
     * @evidence contracts/performance.md#efficient-algorithms A spelling below the root costs one resolve and one prefix comparison; other spellings attempt one memoized parent realpath.
     * @evidence contracts/performance.md#reuse-equivalent-work Callers receive the name the containment check computed, so they never compute a relative path again.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Each call returns its pair; only the per-parent realpath memo of the immutable private layout is retained.
     */
    locate(file: string): [string, string] | null;
    /**
     * Read one exact recorded output; absence grants no filesystem fallback.
     *
     * @evidence contracts/common.md#principled-implementation Exact native relative coordinates select one admitted range; the complete range must still be readable and match its content hash before UTF-8 text is returned.
     * @evidence contracts/common.md#clear-and-simple-design The index owns lookup and bounded range reading together without retaining decoded bodies.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unknown or outside names return null and cannot adopt authored bytes from the filesystem.
     * @evidence contracts/common.md#meaningful-documentation The prose states exact membership and no filesystem fallback.
     * @evidence contracts/portability.md#os-neutral-implementation Shared coordinate resolution preserves native directory aliases and rejects distinct siblings; no filename case policy is guessed.
     * @evidence contracts/performance.md#efficient-algorithms A spelling below the root costs one prefix comparison and one map lookup, other spellings an optional parent realpath; then only the requested B bytes are read and hashed through the artifact's one retained descriptor.
     * @evidence contracts/performance.md#reuse-equivalent-work One admitted immutable range index serves all reads while Node owns loaded-module caching.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The first read opens one descriptor that later reads share, held until release() or process exit. Successful reads transfer text to the caller without retaining a buffer or per-module history.
     */
    read(file: string): string | null;
    /**
     * Close the descriptor of every artifact this process has read from. An owner
     * that removes run storage inside the reading process calls it first, since
     * an open file can keep its directory from being removed; a later read opens
     * its artifact again. Close failures are ignored: the process is giving the
     * storage up.
     *
     * @evidence contracts/common.md#principled-implementation Every retained descriptor is registered when it is opened, so one call releases exactly the open population.
     * @evidence contracts/common.md#clear-and-simple-design One release point serves each owner that removes storage in-process; readers reopen on demand and need no state of their own.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Nothing is closed that this class did not open, and no removal is attempted here.
     * @evidence contracts/common.md#meaningful-documentation The prose states who calls it, why, and what a later read does.
     * @evidence contracts/portability.md#os-neutral-implementation Closing before removal satisfies hosts that refuse to remove a directory holding an open file and is harmless elsewhere.
     * @evidence contracts/performance.md#efficient-algorithms One close per artifact that served a read.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Releasing handles shares no computation.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The registry holds one entry per artifact with an open descriptor and is emptied here; process exit releases whatever no owner released.
     */
    static release(): void;
    /** Read an entire bounded range or reject truncated storage. */
    private static readAll;
    /** Synchronous writes can be partial; finish each owned buffer. */
    private static writeAll;
    /** A transported output is a normalized native private descendant. */
    private static safeRelative;
    /** SHA-256 over exact bytes, including UTF-8 metadata text. */
    private static digest;
}
