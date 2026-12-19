import type { ITtscBuildContributor } from "./ITtscBuildContributor";
import { PluginBuildEnvironmentWitness } from "./PluginBuildEnvironmentWitness";
import { PluginContentIdentities } from "./PluginContentIdentities";
import type { SourceBuildFilesystemOperations } from "./SourceBuildFilesystemOperations";
import { SourcePluginWorkspace } from "./SourcePluginWorkspace";
/**
 * Build one Go source plugin into a cached executable.
 *
 * `opts.env` is the effective environment for this build; the caller merges
 * inherited and constructor layers using native environment-name identity so a
 * programmatic `TtscCompiler` instance can pin its own Go toolchain
 * (`TTSC_GO_BINARY`), Go build cache (`TTSC_GO_CACHE_DIR`), and Go build
 * variables (`GOFLAGS`, `CGO_*`, …) without mutating the shared `process.env`.
 * CLI callers omit it and inherit `process.env`, so ambient behavior is
 * unchanged.
 *
 * The cache key includes source and toolchain readings. The toolchain witness
 * must hold before Go reads replacement metadata during keying. Before
 * publication the scratch inputs are compared with their recorded digests and
 * the external toolchain witness is checked. Caller-supplied digests must
 * describe the intended inputs. Metadata-based witnesses and sequential
 * observations do not pin files against concurrent changes. Detected
 * differences fail publication. A changed toolchain discards the owned attempt,
 * then takes a new reading and executes or admits under its new key, for at
 * most three epochs. Source readings and request variables stay fixed; native,
 * source and cleanup failures do not retry. Only the successful epoch publishes
 * caller digests. The Go-owned object cache retains Go's tool/action identity
 * semantics; these attempts discard ttsc's failed binary and scratch, not Go's
 * object entries. Optional loader-required package ownership enters the key.
 * Its cold producer admits the entry and linked sources through Go metadata in
 * the actual materialized workspace before compilation; legacy cache artifacts
 * have a different key. Existing binary hits trust the cache producer and key
 * rather than rehashing executable bytes. Default caches are managed locally,
 * while explicit roots retain caller-managed pruning policy; a managed cache is
 * size-pruned after a binary this process compiled, never after adopting one
 * another process published. Every returned cache key registers a reader token
 * retained by this process until exit; registration shares the
 * builder/collector lease, and other consumers register independent readers.
 * Failure to establish ownership propagates. Private opt-in tracing records the
 * mandatory key-creation and pre-build witness gates and adds one diagnostic
 * observation after Go returns. That diagnostic read adds metadata work, not
 * publication permission. A discarded epoch is separately recorded when the
 * bounded build owner starts again.
 *
 * Explicit worker scopes check cancellation between build phases, copied source
 * entries and native commands, including reader admission and final
 * publication. Observed cancellation releases held leases and scratch without
 * starting a new post-build maintenance pass. Native calls and delegated
 * hashing can delay observation; these checkpoints do not impose a hard
 * execution deadline. A watch owner can receive external observations on final
 * failure. These observations support recovery and do not enter the successful
 * digest maps.
 *
 * @evidence contracts/common.md#principled-implementation Each of at most three toolchain epochs compares materialized source digests and checks its own pre-read witness before Go reads replacement metadata, before build or publication, and before cache adoption. A changed epoch publishes nothing and starts again only after its scratch and key lease finish; first source readings and request variables remain fixed. Caller digest maps receive only successful authority. Opted-in cancellation guards stage, copy-entry, native-command, reader and publication admission, while cleanup still finishes. Metadata observations are not an atomic snapshot, and existing executable bytes remain trusted cache-producer output.
 * @evidence contracts/common.md#clear-and-simple-design One owner sequences target resolution, key creation, cache selection and fenced build coordination; private helpers own scratch materialization, Go workspace semantics and publication cleanup.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A changed witness is never overwritten or accepted. A fresh epoch takes a new toolchain reading and performs the actual build or qualified adoption; source, native and cleanup failures stay terminal. No selected SDK tool is warmed by a special command, and no foreign environment or memo is rebased. Shared Go objects retain their owner's toolID/actionID contract; same-version custom tool semantics beyond that contract are not newly guaranteed.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain effective environment, recorded-input comparisons and their trust/observation limits, reader registration and managed versus explicit roots; option-map comments state their reading provenance with blank member separation.
 * @evidence contracts/portability.md#os-neutral-implementation Node path/physical-cache/temp APIs preserve native identities; executable resolution and Windows command handling are isolated owners, and the binary filename explicitly follows its executable platform.
 * @evidence contracts/performance.md#efficient-algorithms At most three epochs redo native toolchain observation, key construction, materialization and guarded admission; the first can key on the load's witnessed same-directory reading instead of observing the toolchain again, and later ones always observe it. Each can run one Go build, preceded by one batched package metadata command when the loader requires ownership admission. The shared compiler reader can itself make three version observations, hence at most nine such cold observations for a persistently moving compiler and no build when its key witness fails. Full-file bytes, entries, path/sort text, contributors, external trees and witness populations drive work. Scoped cancellation is sampled between phases/entries/commands and does not bound native calls or delegated hashing. First source digest readings are reused across epochs, while each scratch is independently checked. Existing lock contention has its separate wait budget and native Go compiler work remains delegated.
 * @evidence contracts/performance.md#reuse-equivalent-work Existing binaries and concurrent builders share the version/platform/source/environment key with reader admission before return, assuming trustworthy cache producers and supplied digest maps. The key's content digests come from the record store when their separable metadata still matches, so a new process does not read unchanged sources, SDK or compiler bytes to find an existing binary (#1722). Fixed trimpath compilation removes disposable snapshot paths from Go object identities. Shared load readings and sequential source/toolchain comparisons reject observed changes; metadata reuse and unobserved concurrent mutation remain the underlying witnesses' limits.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Scratch directories and build/cache leases have finally-based cleanup, including cancellation; cancelled work admits no new post-build prune pass. Scratch removal or lease cleanup can fail, and selected synchronous child settlement does not join arbitrary descendants. Repeated commands can repeat external tool effects; only ttsc-owned failed outputs are discarded, and Go-owned object entries retain their existing lifetime. Pending binary cleanup is best-effort. Reader tokens and their process map grow with distinct physical keys until process exit. Managed pruning attempts age/LRU reclamation while protecting live, unknown and selected entries, so it is not a hard disk bound; explicit roots remain caller-managed.
 */
export declare function buildSourcePlugin(opts: {
    source: string;
    pluginName: string;
    baseDir: string;
    cacheDir?: string;
    contributors?: readonly ITtscBuildContributor[];
    env?: NodeJS.ProcessEnv;
    /** Loader-required ownership of the entry and named linked packages. */
    packageOwnership?: readonly {
        entry: string;
        kind: "executable" | "linked";
    }[];
    /**
     * Digests of the environment each build directory is keyed on, shared by
     * every build of the load and filled with this build's (`computeCacheKey`),
     * so the load reports its plugin sources' states from the same reading.
     */
    environmentDigests?: Map<string, string>;
    /**
     * Witnesses of the readings in `environmentDigests` (`computeCacheKey`), so
     * the first epoch keys on a reading package selection already took. A
     * discarded epoch reads the toolchain again instead.
     */
    environmentWitnesses?: Map<string, PluginBuildEnvironmentWitness.Record>;
    /** The successful workspace's external proof and source-replay eligibility. */
    onWorkspaceEnvironment?: (workspace: {
        matchesSource: boolean;
        qualified: boolean;
        witness: PluginBuildEnvironmentWitness.Record;
    }) => void;
    /** External native observations retained when the final build attempt fails. */
    onWorkspaceFailure?: (witness: PluginBuildEnvironmentWitness.Record) => void;
    filesystem?: Partial<SourceBuildFilesystemOperations>;
    /**
     * Record store the loader opened for this load, so its key reuses content
     * identities across processes (#1722); a standalone build opens its own.
     */
    identities?: PluginContentIdentities.Store;
    label?: string;
    overlayDirs?: readonly string[];
    quiet?: boolean;
    /**
     * Digests of the source directories the caller's load already read, shared by
     * every build of the load and filled with each directory this build keys on
     * (`computeCacheKey`), so the load can report exactly what its binaries were
     * built from.
     */
    sourceDigests?: Map<string, string>;
    /** Pinned-tool manifest readers shared only by this loader request. */
    goModReaders?: Map<string, SourcePluginWorkspace.GoModReader>;
    ttscVersion: string;
    tsgoVersion: string;
}): string;
export declare namespace buildSourcePlugin {
    /**
     * Download the Go modules one source plugin's build resolves into the
     * caller's module cache, without building the plugin.
     */
    function downloadModules(opts: Parameters<typeof buildSourcePlugin>[0]): void;
}
