import type { ITtscCompilerTransformation } from "../../../structures/ITtscCompilerTransformation";
import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
import type { RuntimeInputContents } from "./RuntimeInputContents";
/**
 * Replay the compiler and native input witnesses of a completed runtime build.
 * Read predicates keep their original text or raw-byte codec; absence, entry
 * kind, physical target and directory membership remain independent predicates.
 * Failed or unsupported observations withhold reuse.
 *
 * @evidence contracts/common.md#principled-implementation Replay compares generation witnesses with current existence, stat, decoded text, physical identity and directory membership. Native version-one file, optional-file, entry and directory codecs use explicit tags, raw file/link bytes and sorted nul-delimited records. Compiler text strips UTF-8 BOM or decodes even UTF-16LE/BE bytes before SHA-256; host directory presence uses its separate domain marker.
 * @evidence contracts/common.md#clear-and-simple-design Result admission and declared host inputs stay here. Compiler text, directory listings and native predicate bytes share the bundler's readers.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unknown codecs, failed reads and producer proof failures decline admission. Only ENOENT/ENOTDIR prove absence; other physical-resolution errors remain unavailable. Following stat classifies compiler views while lstat retains native link kinds; only the producer private output subtree is excluded.
 * @evidence contracts/common.md#meaningful-documentation Native prose identifies generation proof, codec ownership and refusal semantics; private helper comments identify query, byte, decoded-text and null/error boundaries.
 * @evidence contracts/portability.md#os-neutral-implementation Native stat, lstat and realpath retain actual kinds, targets and spellings without case assumptions. POSIX realpath comparisons preserve byte identity, including when older records with decoded replacements must be rejected. Compiler directory entries sort by UTF-8 bytes.
 * @evidence contracts/performance.md#efficient-algorithms Replay visits recorded predicates and their bytes or immediate directory entries rather than unrelated trees. Hashing and BOM decoding cost O(bytes), including a big-endian copy; directory codecs cost O(N log N) sorting plus encoded bytes and link queries. Physical resolution follows native path/link traversal.
 * @evidence contracts/performance.md#reuse-equivalent-work Every retained predicate is observed anew to authorize completed-result reuse. Host capture and admission share the producer codec; no path memo, watcher silence or historical hash independently grants authority.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Read buffers, decoded text, paths and sorted directory members are call-local and have no proof-reader byte or entry cap. Synchronous calls retain no handle, watcher, process or historical population; only returned proof values escape.
 */
export declare namespace RuntimeInputProof {
    /**
     * Validate result-level host witnesses and every reported compiler predicate.
     * The caller independently proves the selected compiler, project membership
     * and plugin selection; an absent graph alone grants no completeness. Every
     * recorded environment read must still have its value, or remain unset, in
     * `environment`, the environment the build would spawn its plugins under.
     *
     * `observed` carries the declared host inputs the caller's proof observed
     * just before this admission ({@link observeHostInput}); an input it holds is
     * compared with that observation rather than observed again, and any other is
     * observed here.
     *
     * With `compilerReplayed`, the caller replays the result's complete compiler
     * observations itself ({@link replay}). The graph's compiler predicates and
     * its content projection are taken from that same population, so they are not
     * replayed a second time, which would read every source again; native
     * contributor predicates and host witnesses are still validated here.
     *
     * @evidence contracts/common.md#principled-implementation Explicit incomplete observations and any graph failure reject reuse; host paths require both content and physical witnesses, recorded environment reads require their exact value or absence, and rich compiler predicates are replayed under their own codec.
     * @evidence contracts/common.md#clear-and-simple-design One admission pass delegates individual compiler observations and native codecs.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing witness fields never become an empty successful observation, a changed environment value is a changed input, and only the caller-owned private output subtree is excluded.
     * @evidence contracts/common.md#meaningful-documentation Native prose identifies result admission and the caller's separate completeness obligations.
     * @evidence contracts/portability.md#os-neutral-implementation Native path resolution anchors producer-relative graph keys, current physical paths come from native realpath, and SidecarEnvironment.read applies Windows' case-insensitive variable names.
     * @evidence contracts/performance.md#efficient-algorithms Input and predicate populations drive replay; each read hashes its actual bytes and directories sort immediate entry records.
     * @evidence contracts/performance.md#reuse-equivalent-work Generation witnesses, rather than an identity-key match, decide whether a completed build remains reusable; a host input the caller's proof observed just before is compared with that one observation instead of a second one.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Temporary path and predicate records are invocation-owned without retained handles or history.
     */
    function holds(result: TtscBuildResult, projectRoot: string, emitDir: string, environment: NodeJS.ProcessEnv, compilerReplayed?: boolean, observed?: ReadonlyMap<string, readonly [string | null, string | null]>): boolean;
    /**
     * Observe a declared host input under its existing raw-file or directory-kind
     * codec. Descriptor resolution can declare directories as presence inputs;
     * those are distinct from compiler source reads and directory enumeration.
     * Native identity and metadata bracket existing inputs. An absent lexical
     * entry needs one lstat. A link still needs its target checked separately.
     *
     * @evidence contracts/common.md#principled-implementation Raw file bytes and the existing ttsc:host-input:directory domain marker reproduce the descriptor/native host-input contract, with physical identity and full native metadata checked before and after.
     * @evidence contracts/common.md#clear-and-simple-design One observer supplies the same declared-host codec to input capture and retained-result admission, independently of compiler text and enumeration predicates.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Only ENOENT/ENOTDIR establish absence; unsupported entry kinds, read failures and changing witnesses refuse reuse instead of becoming empty content.
     * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes directory presence from directory membership, states the producer codec and explains failure semantics.
     * @evidence contracts/portability.md#os-neutral-implementation Native following stat, realpath and byte reads retain actual host links and physical spellings without OS-name or separator guesses.
     * @evidence contracts/performance.md#efficient-algorithms An absent lexical entry uses one lstat and no realpath. Present input metadata serves the opening bracket, with following stat for links. File observations hash their actual bytes; directory presence hashes a fixed marker.
     * @evidence contracts/performance.md#reuse-equivalent-work Capture and admission share the producer's codec, but every invocation observes current witnesses and retains no path-only truth.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Read buffers and stat records are call-local; synchronous filesystem calls leave no retained handle or watcher.
     */
    function observeHostInput(file: string): readonly [string | null, string | null];
    /**
     * Replay a compiler's complete filesystem observations against the disk and
     * name the first path whose answer moved, or `undefined` when every predicate
     * still holds.
     *
     * The population is every question the compiler asked while it built one
     * result (`TtscBuildResult.compilerObservations`). When each still has its
     * recorded answer, compiling again would load the same configuration, root
     * files, resolved modules and source text, so the stored result stands
     * without running the compiler (samchon/ttsc#1852). An added root appears as
     * a changed directory listing, a new higher-priority resolution candidate as
     * a file that now exists, an edit as a changed text hash.
     *
     * A read file's text hash comes from `contents`, which proves an unchanged
     * file from its metadata and reads only one that moved. A `package.json` read
     * as package metadata whose text moved still holds when the members the
     * compiler reads hash as recorded in `manifests`; the producer records no
     * projection for one the Program imports as a JSON module, whose whole text
     * is checked and emitted. Paths inside `excluded`, the producer's own private
     * output root, are not inputs.
     *
     * @param observations The stored result's complete observation population.
     * @param excluded The private output root of the build that produced it.
     * @param contents An open content session using {@link textCodec}.
     * @param first Paths to ask before the others, such as those that moved in
     *   earlier proofs of the same build. The rest are asked in the order most
     *   likely to find a moved answer early: read files outside installed
     *   packages, other read files, then everything else.
     * @param manifests The result's `manifestProjections`, if any.
     * @evidence contracts/common.md#principled-implementation Equal answers to every recorded compiler question reproduce the compiler's inputs; each predicate kind is compared under the codec it was recorded in, and any unobservable state is a moved answer.
     * @evidence contracts/common.md#clear-and-simple-design One pass visits the population; the content session owns byte reuse and this function owns predicate comparison.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No predicate is skipped for a recognized path or kind; only the producer's private output subtree is excluded, and native-codec predicates, which a compiler population never carries, refuse the replay.
     * @evidence contracts/common.md#meaningful-documentation Native prose states why the population is sufficient, how each kind of change surfaces, and the exclusion.
     * @evidence contracts/portability.md#os-neutral-implementation Following stat classifies as the compiler's view does; physical paths come from the session's native resolution, with a per-path native resolution before any difference is declared, so a case or short-name spelling is not mistaken for a retarget.
     * @evidence contracts/performance.md#efficient-algorithms P predicates cost one metadata request each, one more per read file, one enumeration per observed directory listing and the bytes of only the files whose proof moved; physical resolution is shared per directory.
     * @evidence contracts/performance.md#reuse-equivalent-work A stored result is reused under equal answers to the questions that produced it, the same condition under which the compiler itself would rebuild it identically.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Enumeration lists and resolved directories are call-local; the session keeps its own rows and no handle is retained.
     */
    function replay(observations: Readonly<Record<string, ITtscCompilerTransformation.IInputObservation>>, excluded: string, contents: RuntimeInputContents.Session, first?: readonly string[], manifests?: Readonly<Record<string, string>>): string | undefined;
    /**
     * {@link replay} in bounded steps: it yields after every 256 predicates, so a
     * launcher that proves a build while its program runs can stop between them
     * when the program ends (samchon/ttsc#1859).
     *
     * @evidence contracts/common.md#principled-implementation The same predicates in the same order as replay; batching changes when they are asked, not their answers.
     * @evidence contracts/common.md#clear-and-simple-design replay drains this generator, so one body serves both.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The answer exists only when the generator completes; a stopped replay proves nothing.
     * @evidence contracts/common.md#meaningful-documentation The prose states the batch size and why it exists.
     * @evidence contracts/portability.md#os-neutral-implementation As replay.
     * @evidence contracts/performance.md#efficient-algorithms As replay, with one yield per batch.
     * @evidence contracts/performance.md#reuse-equivalent-work As replay.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The generator holds the ordered predicates until it completes or is dropped. The caller owns the content session and its directory memo.
     */
    function replaySteps(observations: Readonly<Record<string, ITtscCompilerTransformation.IInputObservation>>, excluded: string, contents: RuntimeInputContents.Session, first?: readonly string[], manifests?: Readonly<Record<string, string>>): Generator<void, string | undefined>;
    /**
     * The content codec of a compiler's read observations: SHA-256 of the text
     * the compiler host returned, with a UTF-8 byte-order mark removed and UTF-16
     * decoded, as the producer hashes it. Its name keeps these records apart from
     * raw-byte ones, so the two kinds of hash are never compared. The replay,
     * which owns this codec's use, states its grounds.
     */
    const textCodec: RuntimeInputContents.Codec;
}
