import { PluginBuildEnvironmentWitness } from "./PluginBuildEnvironmentWitness";
import { PluginContentIdentities } from "./PluginContentIdentities";
import { SourcePluginWorkspace } from "./SourcePluginWorkspace";
/**
 * Observe Go-selected packages under the native builder's workspace policy.
 *
 * Metadata does not compile dependencies or certify a later build. A cold build
 * repeats ownership admission in its proven, materialized workspace.
 *
 * @evidence contracts/common.md#principled-implementation The selected Go tool, effective environment, shared workspace writer and actual copied package inputs determine package names and errors; Go remains the build-constraint and package-validity authority.
 * @evidence contracts/common.md#clear-and-simple-design One namespace separates contextual observation, metadata framing and ownership admission; source-only contributions are observed inside their selected host module.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No filename exception or partial tag parser classifies packages. Go Error and empty production-file selections are rejected rather than trusting Name from an erroneous package.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes metadata selection from compilation and later materialized admission.
 * @evidence contracts/portability.md#os-neutral-implementation Native path/fs operations and the shared Go tool selector preserve environment-name and path identity without blanket case folding; Go itself applies target platform and cgo selection.
 * @evidence contracts/performance.md#efficient-algorithms One list command observes all distinct package entries in each prepared context. Context materialization traverses and copies admitted host/contributor files; workspace setup delegates manifest commands and list skips dependency loading. Framing and JSON parsing process complete output bytes, and retained results scale with selected packages/files.
 * @evidence contracts/performance.md#reuse-equivalent-work Entries are deduplicated within a contextual observation; callers group equivalent module contexts for one load. With a record store, a successful selection is answered across loads and processes under an identity built from the content of everything Go reads, so any source, overlay, contributor, manifest, Go variable or toolchain change observes Go again (#1721); erroneous selections are never recorded. Cold admission uses the already prepared real build workspace.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Each metadata scratch has finally-based retirement-aware cleanup, and capture resources belong to spawnGoTool. Unknown native retirement retains scratch under the existing scope; results and complete output remain caller-owned with no independent byte ceiling.
 */
export declare namespace NativeSourcePackages {
    /**
     * Go-selected package identity, production files and diagnostic.
     *
     * @evidence contracts/common.md#principled-implementation Go supplies these observations; Name alone is not valid ownership when Error exists or production files are absent.
     * @evidence contracts/common.md#clear-and-simple-design One record preserves the fields needed by admission without interpreting constraints.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A record is not proof of compilation or later input stability.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation Dir preserves native spelling; other fields are Go-owned text.
     * @evidence contracts/performance.md#efficient-algorithms A type executes no algorithm.
     * @evidence contracts/performance.md#reuse-equivalent-work The type establishes no result cache.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The type acquires no handles; its caller owns record lifetime.
     */
    interface Package {
        /** Physical package directory reported by Go. */
        Dir?: string;
        /** Selected package name; an error does not make it authoritative. */
        Name?: string;
        /** Selected ordinary Go source basenames. */
        GoFiles?: string[];
        /** Selected cgo source basenames. */
        CgoFiles?: string[];
        /** Go-owned package diagnostic. */
        Error?: {
            Err: string;
        };
    }
    /**
     * One load's readings, shared by its package selections and its builds:
     * source directory digests and module build-environment digests, each by
     * absolute directory. The builds fill and report the same maps, so a load
     * reads each directory and each module's toolchain once.
     *
     * @evidence contracts/common.md#principled-implementation The maps and the overlay list carry readings already taken in this load under its fixed effective environment and compiler line; builds still take their own environment reading with a witness.
     * @evidence contracts/common.md#clear-and-simple-design The readings already owned by the loader travel together.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The maps never outlive the load; cross-process reuse belongs to the record store.
     * @evidence contracts/common.md#meaningful-documentation Members state their keys and values.
     * @evidence contracts/portability.md#os-neutral-implementation Keys are native absolute paths.
     * @evidenceExclude contracts/performance.md#efficient-algorithms A record type runs no algorithm.
     * @evidence contracts/performance.md#reuse-equivalent-work Selections and builds of one load share one reading per directory and module.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The loader owns both maps for one load.
     */
    interface SelectionReadings {
        /** `pluginSourceDigest` of each directory this load read. */
        sources?: Map<string, string>;
        /** Build-environment digest of each module root this load read. */
        environments?: Map<string, string>;
        /**
         * Witness of each reading in `environments`, so a build of the same
         * directory keys on that reading instead of probing Go again.
         */
        witnesses?: Map<string, PluginBuildEnvironmentWitness.Record>;
        /**
         * The ttsc overlay modules of this load's compiler line
         * (`SourcePluginWorkspace.findTtscOverlayDirs`), found once for the load.
         */
        overlays?: readonly string[];
        /**
         * Current native witness observations shared only across one synchronous
         * batch of package selections; never reused across yields or builds. They
         * serve the checks that decide whether a recorded reading or answer
         * replaces a new one; a check that follows a new reading observes again.
         */
        currentWitnessReadings?: Map<string, string>;
    }
    /**
     * Observe entries together in a private module layout for their context.
     *
     * @evidence contracts/common.md#principled-implementation The original source module pins the selected native Go tool before copying. Actual observations retain their owning manifests; prospective nested observations replace only scratch root manifests with the maintained generic host manifests. Source-only final admissions enter their selected host module.
     * @evidence contracts/common.md#clear-and-simple-design Copying, workspace construction and batched reading have separate owners.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Go interprets tags, suffixes, cgo and manifests; selected errors are returned for admission, not overwritten by guessed kinds.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation Native copy/path and selected tool/environment owners preserve platform identity; contribution target containment is checked.
     * @evidence contracts/performance.md#efficient-algorithms Copies admitted host/contributor bytes and enumerates entries; workspace setup reads manifests and one list command skips dependencies.
     * @evidence contracts/performance.md#reuse-equivalent-work All entries share one prepared context; optional readers are scoped to one load and the same selected tool/effective environment. A supplied record store answers an equal selection without copying or running Go, under the content identity of the module, contributors, overlays, proposal manifests, toolchain/environment digest, Go variables, entries and command; an answer is recorded only when the copies matched their keyed digests, no package reported an error and the overlays still held their digests after Go ran.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Finally releases owned scratch through retirement authority; unknown native closure defers removal and capture cleanup remains delegated.
     */
    function inspect(opts: {
        source: string;
        pluginName: string;
        projectRoot?: string;
        env?: NodeJS.ProcessEnv;
        packages: readonly {
            entry: string;
            source?: string;
            name?: string;
        }[];
        readers?: Map<string, SourcePluginWorkspace.GoModReader>;
        proposal?: boolean;
        /**
         * Record store under which an equal selection is answered without Go
         * (#1721); without it every load runs the full observation.
         */
        identities?: PluginContentIdentities.Store;
        /**
         * The load's source and environment readings, shared with its builds so one
         * load reads each directory and each module's toolchain once.
         */
        readings?: SelectionReadings;
    }): Package[];
    /**
     * Group one load's standalone candidates by their actual owning module.
     *
     * @evidence contracts/common.md#principled-implementation Bounded module resolution groups package entries under the module that a standalone build uses; selected errors remain terminal at ownership admission.
     * @evidence contracts/common.md#clear-and-simple-design A map groups input indices, one contextual observation serves each module, and ordered output preserves caller identity.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No selected tool or workspace error is converted to a fallback observation. Cancellation remains terminal through checkpoints.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation Native module roots retain their selected spelling, without blanket case folding.
     * @evidence contracts/performance.md#efficient-algorithms One grouping pass plus contextual copies and metadata work for each distinct module; output storage scales with input population.
     * @evidence contracts/performance.md#reuse-equivalent-work Equivalent entries in a module share one list; overlay module observations share the load's selected-tool readers, and the load's readings and record store reach each contextual observation so equal selections are answered from their content identity.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Grouping/maps/results live for this call/load; scratch and native captures remain with inspect/read.
     */
    function ownPackages(inputs: readonly {
        source: string;
        label: string;
    }[], env: NodeJS.ProcessEnv, readers?: Map<string, SourcePluginWorkspace.GoModReader>, identities?: PluginContentIdentities.Store, readings?: SelectionReadings, projectRoot?: string): Package[];
    /**
     * Propose ownership with the candidate-selected tool before final admission.
     *
     * Nested transform sources retain their admitted source-module layout but use
     * unchanged generic host root manifests in scratch. Their outer module graph
     * and toolchain are not source-only build authority. Module-root and check
     * sources retain their actual owning module. Executable proposals must agree
     * in the actual own module; linked proposals in each chosen actual host.
     *
     * @evidence contracts/common.md#principled-implementation Candidate tool selection occurs at the original owning module and effective environment; only prospective nested source-only manifests change in owned scratch before Go interprets the normal generated workspace.
     * @evidence contracts/common.md#clear-and-simple-design One grouping pass shares each module/proposal context and returns whether actual own-module observation already occurred.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Errors propagate; no fixed-point retry, manual constraint parser or ignored outer toolchain command determines kind.
     * @evidence contracts/common.md#meaningful-documentation Native prose states deterministic proposal authority and mandatory final ownership confirmation.
     * @evidence contracts/portability.md#os-neutral-implementation Native module/tool/environment owners preserve candidate-relative tool and source layout identity.
     * @evidence contracts/performance.md#efficient-algorithms Groups inputs by module and actual/prospective mode, copies each admitted module once per context, and batches entries through Go metadata; retained work scales with source bytes and distinct contexts.
     * @evidence contracts/performance.md#reuse-equivalent-work Equivalent entries share one observation and per-load manifest readers; a result crosses loads only through the record store's content identity, so a changed context observes Go again.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Group records live for this call; scratch/process cleanup remains with inspect and no independent output byte cap is imposed.
     */
    function propose(inputs: readonly {
        source: string;
        label: string;
        ownModule?: boolean;
    }[], env: NodeJS.ProcessEnv, readers?: Map<string, SourcePluginWorkspace.GoModReader>, identities?: PluginContentIdentities.Store, readings?: SelectionReadings, projectRoot?: string): Array<{
        observation: Package;
        ownModule: boolean;
    }>;
    /**
     * Read metadata in an already prepared workspace, including cold builds.
     *
     * @evidence contracts/common.md#principled-implementation Actual Go list uses the supplied pinned tool, effective build environment and builder flags; results are matched to requested physical directories.
     * @evidence contracts/common.md#clear-and-simple-design One command handles distinct entries, framing delegates to parse, and physical lookup restores requested order.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Nonzero status, launch failure and missing package records propagate; no dependency compilation or fabricated success replaces Go output.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation The existing Go spawn owner supports native tools/wrappers, while native realpath matches package identities.
     * @evidence contracts/performance.md#efficient-algorithms Deduplication and result indexing scan entry/record populations; full output capture/framing and native physical-path lookups add byte/lookup costs.
     * @evidence contracts/performance.md#reuse-equivalent-work Duplicate entry requests share one command result within this prepared context; no result survives a subsequent read.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Capture cleanup belongs to spawnGoTool; returned records and decoded output are invocation-local, with no independent byte ceiling.
     */
    function read(opts: {
        cwd: string;
        entries: readonly string[];
        env: NodeJS.ProcessEnv;
        goBinary: string;
        pluginName: string;
        projectRoot?: string;
        additionalProjectRoots?: readonly string[];
        overlay?: string;
    }): Package[];
    /**
     * Require a valid production package and agreement with requested ownership.
     *
     * @evidence contracts/common.md#principled-implementation Go Error is terminal and Name is admitted only with ordinary or cgo production files; main means executable, and a requested kind must agree without reclassification.
     * @evidence contracts/common.md#clear-and-simple-design One admission function is shared by preliminary resolution, selected-host linking and cold build checks.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Test-only names and erroneous mixed-package names cannot claim ownership.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation This decision consumes Go text and counts without native path assumptions.
     * @evidence contracts/performance.md#efficient-algorithms A fixed number of field/count checks precedes one exact name comparison.
     * @evidence contracts/performance.md#reuse-equivalent-work Every current observation is checked directly; no kind cache is retained.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The function acquires no native resources and returns one kind string.
     */
    function kind(input: Package, label: string, expected?: "executable" | "linked"): "executable" | "linked";
    /**
     * Frame Go's JSON object stream and validate the selected fields.
     *
     * @evidence contracts/common.md#principled-implementation A string/escape-aware brace state machine frames complete objects before standard JSON parsing; invalid framing and field shapes throw.
     * @evidence contracts/common.md#clear-and-simple-design Framing, JSON decoding and selected-field validation are explicit sequential steps.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Braces inside diagnostic strings cannot split records; no textual replacement fabricates a JSON array.
     * @evidence contracts/common.md#meaningful-documentation Native prose states this operation's authority and delegated boundaries; fields retain separate native comments.
     * @evidence contracts/portability.md#os-neutral-implementation JSON is a platform-neutral wire format and Dir bytes are preserved unchanged.
     * @evidence contracts/performance.md#efficient-algorithms One character pass frames output, followed by JSON parsing and selected filename-array validation; complete object slices/records scale with output bytes.
     * @evidence contracts/performance.md#reuse-equivalent-work Each output stream is decoded once and retained only by the caller; no prior stream is reused.
     * @evidence contracts/performance.md#bound-retention-and-release-resources No handles are acquired; complete input/slices/decoded records can coexist without a separate byte cap.
     */
    function parse(output: string): Package[];
}
