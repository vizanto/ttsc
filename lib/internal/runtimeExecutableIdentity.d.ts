import { PluginContentIdentities } from "../plugin/internal/source/PluginContentIdentities";
/**
 * Fingerprint an absolute executable's spelling, target and actual bytes.
 *
 * A changed link, file, or read failure yields no reusable identity. Metadata
 * brackets the streamed read. Concurrent writes that evade every filesystem
 * observation remain outside this snapshot guarantee.
 *
 * With a record store, the bytes of an unchanged executable are proven from its
 * metadata instead of streamed again (`PluginContentIdentities`, #1723): the
 * recorded digest stands only while the physical file's identity, size and both
 * stamps match the record and its modification stamp is separable from a
 * reference the store minted. A plugin load asks for this identity several
 * times, and every launch is a new process, so streaming an 85 MB runtime each
 * time cost about 0.9 s per launch. Without a store, or when that proof is
 * unavailable, the file is streamed as before.
 *
 * A completed plugin emit can request content identity without metadata in the
 * returned key. Native metadata still brackets or authorizes the content read;
 * physical target, lexical/target modes and actual bytes remain in that key.
 * This allows harmless link-count or timestamp changes without equating changed
 * executable content. Other consumers retain object identity, size and mtime.
 *
 * No returned key carries ctime. Windows updates a new executable's ctime when
 * it runs without writing its bytes, so a key compared across a launch would
 * otherwise refuse the compiler that just ran. Digest records and every
 * streamed read still require unchanged ctime, so a change only ctime reveals
 * forces a fresh read instead of reusing a recorded digest.
 *
 * @param runtime The executable, absolute.
 * @param identities Optional record store of the caller's plugin cache.
 * @param includeMetadata True retains device, inode, mode, size and mtime.
 *   False retains target, modes and bytes.
 * @evidence contracts/common.md#principled-implementation All returned keys include physical path, both modes and SHA-256. The metadata projection also keeps device, inode, size and mtime. Every digest uses the full metadata bracket, ctime included, or a record with a current separable signature, regardless of the returned projection.
 * @evidence contracts/common.md#clear-and-simple-design This one native owner supplies the same identity to runtime capability and plugin caches; the record store owns metadata reuse and a private helper owns the bracketed stream.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Metadata alone never stands for bytes: reuse needs a record written under unchanged separable metadata around an actual read, which a same-tick rewrite or restored timestamps cannot satisfy because change time and the minted reference move.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains absolute-path scope, failure meaning, the record proof and the remaining concurrent-mutation limitation, with separate prose and tags.
 * @evidence contracts/portability.md#os-neutral-implementation Node native realpath and bigint stat preserve link/target identity on supported hosts; absolute paths use native platform semantics, and unreadable or non-regular targets cannot be reused.
 * @evidence contracts/performance.md#efficient-algorithms A proven record costs one or two stats (reusing lexical bigint metadata when the spelling is not a link and matches its realpath) and one small file read; otherwise a sequential read hashes B bytes with one 64 KiB buffer instead of a complete executable allocation. Native path/realpath/stat observations and serialized metadata add text/lookup costs.
 * @evidence contracts/performance.md#reuse-equivalent-work Processes share an executable digest only through the record store's separable-signature proof; without a store every call streams the file.
 * @evidence contracts/performance.md#bound-retention-and-release-resources One descriptor and one fixed buffer belong to a streamed read; finally attempts closure after read/observation failures as well as success. A close failure returns no identity but cannot confirm native release. Opt-in opened/closed/close-failed observations carry one trace-only call id and actual descriptor, PID/thread and already observed physical identity. Records belong to the single-file collector.
 */
export declare function runtimeExecutableIdentity(runtime: string, identities?: PluginContentIdentities.Store, includeMetadata?: boolean): string | undefined;
