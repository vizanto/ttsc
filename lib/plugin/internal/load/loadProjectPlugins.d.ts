import { WatchInputPublication } from "../../../compiler/internal/build/WatchInputPublication";
import type { ITtscProjectPluginConfig } from "../../../structures/ITtscProjectPluginConfig";
import type { ITtscLoadedNativePlugin } from "../../../structures/internal/ITtscLoadedNativePlugin";
import type { ITtscParsedProjectConfig } from "../../../structures/internal/ITtscParsedProjectConfig";
import type { TtscPluginSourceInputsHandler } from "../../../structures/internal/TtscSingleFileEmitOptions";
import { CompilerTarget } from "../source/CompilerTarget";
import { PluginBuildEnvironmentWitness } from "../source/PluginBuildEnvironmentWitness";
import { PluginContentIdentities } from "../source/PluginContentIdentities";
/**
 * Resolve, load, and build all native plugin sidecars for a TypeScript project.
 *
 * Reads the project config, discovers plugin entries (from tsconfig and package
 * auto-discovery), validates and composes their descriptors, then invokes
 * `buildSourcePlugin` to compile each Go source package into a cached binary.
 * Native ownership comes from the selected Go packages in generated build
 * workspaces. The source-selected tool proposes nested transform ownership
 * under generic host manifests while preserving source-relative input layout.
 * Main proposals must agree in their full owning module; linked proposals must
 * agree inside every selected transform host. Errors or disagreement terminate
 * the load rather than changing the proposed kind. Watch callers first receive
 * structurally selected source/module/contributor repair interests, before
 * metadata can reject them. Valid records then narrow those interests to the
 * exact build directories; interests alone never admit a plugin, certify a kind
 * or supply reusable source-state proof. Returns the ordered native plugins,
 * parsed project config, recorded JavaScript-host inputs and unresolved
 * selection candidates, and the keyed state of reported Go source directories
 * supplied to the builds (`pluginSources`): each plugin's module root and each
 * contributor's source, with its state (`pluginSourceState`), the sources as
 * the build read them together with the environment a build there is keyed on.
 * Directories within ttsc's installed package, including its overlays and the
 * fallback linked-plugin host, are keyed but omitted from this report under the
 * installed-package/version ownership policy. That policy does not prove the
 * installation cannot be edited in place. Descriptor completeness relies on the
 * runtime recorder's status and the descriptor's explicit external-read
 * declaration. Sequential content, metadata and physical-path observations are
 * not an atomic snapshot or detection of every omitted read.
 *
 * Synchronous callers require synchronous watch-input handlers; use
 * {@link loadProjectPlugins.async} to await a worker's baseline publication.
 *
 * @param options.binary - Absolute path to the ttsc native helper binary.
 * @param options.cacheDir - Override the plugin binary cache directory.
 * @param options.cwd - Working directory for resolving relative paths.
 * @param options.entries - Explicit plugin entries; `false` disables all
 *   plugins (skips both tsconfig entries and package auto-discovery).
 * @param options.env - Effective environment for source-plugin builds and
 *   isolated descriptor evaluators, including the `ttsx` fallback, merged with
 *   native environment-name identity. Defaults to `process.env` for CLI
 *   callers, so ambient behavior is unchanged.
 * @param options.file - Path to the tsconfig/jsconfig file.
 * @param options.pluginConfigDir - Caller-declared consumer directory for
 *   plugin packages, factory contexts and config-file discovery.
 * @param options.projectRoot - Override the source root, native working
 *   directory, cache anchor and returned relative Go-source base.
 * @param options.tsconfig - Alias for `file`.
 * @evidence contracts/common.md#principled-implementation The loader brackets discovery at the selected config or explicit pluginConfigDir and factories receive that consumer anchor, independently of the source root retained for descriptor/native process cwd, caches and relative Go sources. It validates declarations before publishing conservative source repair interests. Metadata refusal remains terminal; valid records narrow watch interests before final admission/build, while contradictory content or physical observations are omitted from proof rather than retroactively blessed.
 * @evidence contracts/common.md#clear-and-simple-design The operation owns one ordered load generation; private helpers separate discovery, evaluation, validation, composition and proof merging, while package resolution and source building remain their own modules.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Descriptor module caches are isolated rather than deleting application singletons. ttsx retry occurs only for explicit supported TypeScript loader incompatibility, with plugins disabled to avoid recursive self-hosting; arbitrary descriptor failures are not retried into false success.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc explains result provenance, environment and path options; helper comments explain input races, conservative proof omission, fallback authority and cleanup. Member/tag spacing and separated concepts follow the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native path/file-URL conversion, createRequire and hidden spawn with explicit argv/environment implement OS-neutral selection and process execution. Physical identities are preserved separately from lexical candidates; Bun-specific differences are capability decisions, not OS guesses.
 * @evidence contracts/performance.md#efficient-algorithms Input merging and conflicts use Sets/maps and sorted path populations, with path/key/value byte costs. Discovery can repeat config/manifest/candidate reads and full hashes; descriptor work includes runtime probes, full observation/JSON processing and possibly synchronous evaluation. Watch-only preliminary publication can temporarily digest/watch the full admitted module as well as its package before kind is known; callbacks delegate topology reconciliation. Load-local replacement readings serve preliminary and final publication. Package selection groups equivalent module contexts and batches entries through Go list without dependency compilation; per-load selected-tool manifest readers share overlay readings. Builds delegate source/environment hashing, copying, cold materialized ownership admission and Go execution; per-load digest maps share selected work. Composition can be quadratic in configured plugins/aliases, and native lookup/file/output bytes are not bounded by plugin count alone.
 * @evidence contracts/performance.md#reuse-equivalent-work Descriptor hits require the cache's context/environment/runtime/version identity and matching recorded projections, subject to producer declarations and sequential-observation limits; post-evaluation verification shares one per-entry observation map across parsed, runtime and merged host-input checks (and reuses the cache reader's just-observed hashes and realpaths on a hit), dropped as soon as the entry settles. Bracketed project-host discovery shares its resolved direct-dependency manifests with the same load's entry resolver. Synchronous multi-directory package-selection and plugin-source loops share a loop-local witness observation map without crossing yields or builds. Per-load source/environment maps share directory-keyed digests between package selection and builds, and one selected transform host serves linked contributors. Across processes, the record store opened here proves unchanged sources, toolchain and runtime from separable metadata and answers equal package selections and runtime probes (#1721, #1722, #1723); a store whose root lies inside a plugin source is withdrawn before any source is proven. These identities do not certify every undeclared read or atomic filesystem stability.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Finally restores injected environment locators, attempts evaluator directory removal and closes direct-evaluator diagnostic descriptors. Close/removal can fail; synchronous completion concerns the selected evaluator and does not certify arbitrary descendants are gone. Generation maps/results scale with observed data, and disk diagnostics/result/observation files have no independent byte ceiling here. Default disk pruning has its own interval/protection/failure policy; explicit roots remain caller-owned.
 */
export declare function loadProjectPlugins(options: {
    /** Absolute native ttsc helper used in descriptor factory contexts. */
    binary: string;
    /** Caller-owned cache-root override; omitted for workspace-local policy. */
    cacheDir?: string;
    /** Invocation working directory for project discovery and relative inputs. */
    cwd?: string;
    /** Replacement plugin list, false to disable, or omitted for discovery. */
    entries?: readonly ITtscProjectPluginConfig[] | false;
    /** Effective build/evaluator environment, already merged by API callers. */
    env?: NodeJS.ProcessEnv;
    /** Explicit project config, resolved from cwd. */
    file?: string;
    goModulesOnly?: true;
    /**
     * Record store the caller already opened for this invocation, so its later
     * native spawns share it; the loader opens its own when omitted.
     */
    identities?: PluginContentIdentities.Store;
    /**
     * Observe plugin build roots before building, including failed builds, with
     * the record store that proves their states (#1728).
     */
    onWatchInputs?: TtscPluginSourceInputsHandler;
    /** Caller-selected anchor for plugin-owned configuration discovery. */
    pluginConfigDir?: string;
    /** Resolve an owner's source registrations for one shared emit host. */
    workspaceOwner?: boolean;
    /**
     * Only a caller dispatching the linked adapter may omit its standalone
     * binary.
     */
    skipStandaloneCheck?: true | ((plugins: ITtscLoadedNativePlugin[]) => boolean);
    /** Project root override for generated config wrappers. */
    projectRoot?: string;
    /** Alias for the selected file option. */
    tsconfig?: string;
}): {
    /**
     * Whether config selection has complete observations. Module-based extends is
     * unproved; descriptor/module proof is carried separately by host inputs.
     */
    discoveryInputsComplete: boolean;
    /** Inputs only the native plugin reads, whose proof must come from it. */
    deferredHostInputs: string[];
    /**
     * Whether every descriptor reported complete runtime observations and an
     * explicit external-read declaration (`declaresHostInputReads`). This flag
     * does not discover reads omitted by that producer. Without the declaration,
     * the host inputs cannot prove the load's answer to a later launch. The
     * runtime must also explicitly complete its module observations; retained
     * partial records do not establish that declaration's input graph.
     */
    descriptorReadsDeclared: boolean;
    /**
     * The discovery projection (`DiscoveryManifestProjection`) of each host input
     * plugin discovery alone read, beside its {@link hostInputHashes} entry: a
     * later state of that input whose projection is this one changes nothing the
     * load read. Empty when another reader of the input, or a descriptor that did
     * not declare its reads, could read other members.
     */
    discoveryManifestProjections: Record<string, string>;
    /** Content observations captured when host inputs influenced the load. */
    hostInputHashes: Record<string, string | null>;
    /** Physical observations captured alongside the host-input reads. */
    hostInputRealpaths: Record<string, string | null>;
    /** Reported loader inputs, including unresolved discovery candidates. */
    hostInputs: string[];
    /**
     * Negative-only descriptor observation status. It records an incomplete
     * producer channel independently of external-read declarations or dropped
     * mutation witnesses; omission makes no positive completeness claim.
     */
    observationsComplete?: false;
    /** A later load must recreate the generated Go workspace before reuse. */
    workspaceReplayRequired?: true;
    /** Full external workspace metadata grouped by watchable paths. */
    workspaceInputs?: ReturnType<typeof PluginBuildEnvironmentWitness.watchInputs>;
    /**
     * Record store this load proved its inputs through, for the invocation's
     * later native spawns (#1723); absent when the project loads no plugin.
     */
    identities?: PluginContentIdentities.Store;
    /** Check-stage entries followed by transform-stage entries in stable order. */
    nativePlugins: ITtscLoadedNativePlugin[];
    /** Ready-to-link transform entries owned by a workspace dependency. */
    workspace?: {
        plugins: Omit<ITtscLoadedNativePlugin, "binary">[];
        link(sources: readonly string[]): string;
        environment(): ReturnType<typeof PluginBuildEnvironmentWitness.watchInputs> | undefined;
    };
    /** Selected native compiler target for compatibility checks. */
    compilerTarget?: CompilerTarget.Line;
    /** Plugin-provided Go directory states that the actual builds were keyed on. */
    pluginSources: Record<string, string>;
    /** Resolved project values and logical/physical configuration identity. */
    project: ITtscParsedProjectConfig;
};
/**
 * Keep synchronous loading and awaited watch handoffs on one load sequence.
 *
 * @evidence contracts/common.md#principled-implementation Both completion modes advance one ordered discovery, admission, publication and build sequence. Awaited stepping preserves baseline-before-read handoffs before package selection and source builds, including empty selection and conservative repair roots.
 * @evidence contracts/common.md#clear-and-simple-design The namespace adds an awaited runner beside synchronous loading and exposes one generator to build orchestration; existing helpers retain discovery, validation and compilation responsibilities.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Publication suspension retains failed-build interests and source proof rather than rebuilding a baseline after compilation. Pending publication cannot establish observation; rejection enters the real load failure path without replacing admission or native builds.
 * @evidence contracts/common.md#meaningful-documentation Entry prose distinguishes completion modes, baseline-before-read ordering and internal sequence completion/rejection duties; the primary loader documents input and result provenance.
 * @evidence contracts/portability.md#os-neutral-implementation The shared sequence retains existing native resolution, paths, environment and argument-array handling; the namespace adds no independent boundary.
 * @evidence contracts/performance.md#efficient-algorithms Discovery, source hashing, Go metadata, validation and builds retain their original input costs; each publication adds one suspension without repeating those phases.
 * @evidence contracts/performance.md#reuse-equivalent-work Validated descriptor/source records and load-local digest/reader sharing remain available across suspension; the completion wrapper retains no reusable load or in-flight cache.
 * @evidence contracts/performance.md#bound-retention-and-release-resources One load generation stays live while its current handoff settles; evaluator cleanup and returned-generation ownership remain with the sequence, and handler rejection enters generator cleanup.
 */
export declare namespace loadProjectPlugins {
    /**
     * Load plugins after each watch owner confirms its reported input baseline. A
     * rejected handoff fails loading before the next source read or build.
     */
    function async(options: Parameters<typeof loadProjectPlugins>[0]): Promise<ReturnType<typeof loadProjectPlugins>>;
    /**
     * Produce one load, suspending at each watch-input handoff before continuing.
     * Internal build orchestration consumes the whole sequence with its chosen
     * completion runner. Each step and its cleanup inherit the selected project's
     * scratch boundaries, which are restored before suspension.
     */
    function steps(options: Parameters<typeof loadProjectPlugins>[0]): WatchInputPublication.Sequence<ReturnType<typeof loadProjectPlugins>>;
}
