import { RuntimeBuildCache } from "../../compiler/internal/build/RuntimeBuildCache";
import type { TtscCommonOptions } from "../../structures/internal/TtscCommonOptions";
import { type OwningModuleOptions } from "./runtime/OwningModuleOptions";
/**
 * Build the owning project and locate the JavaScript emitted from the requested
 * entry for `ttsx`. An entry excluded from that project receives a checked
 * single-entry build inheriting its compiler settings.
 *
 * Discovery uses the caller's spelling while emit ownership uses filesystem
 * identity. The result transfers the process-owned runtime directory to the
 * caller for execution and cleanup. After context creation returns, preparation
 * failure attempts relinquishment and removal here; native lock or cleanup
 * failure can prevent release. Context construction owns its acquisition
 * failures. Successful execution must release the transferred directory through
 * the runtime directory protocol.
 *
 * Source ownership comes from the completed compiler's output-to-source record;
 * a producer without that record is unsupported for checked execution. An
 * observed empty output inventory selects the checked single-entry build and
 * supplies no authority to execute output from the empty project.
 *
 * @evidence contracts/common.md#principled-implementation Project discovery retains the requested lexical anchor; validated compiler provenance, not a stem or source-map inference, supplies EmitOwnershipIndex with actual output ownership. An observed empty JavaScript inventory or proven excluded entry selects the checked single-root build, which must supply its own ledger before execution.
 * @evidence contracts/common.md#clear-and-simple-design Context creation, project compilation, entry fallback and output selection have distinct helpers. After a context returns, one failure boundary attempts cleanup without replacing the original error; construction owns earlier acquisition failures.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing or malformed provenance cannot authorize emitted bytes. An empty inventoried build serves nothing and selects the excluded-entry build, which inherits actual project settings and proves its own output rather than stripping source or fabricating an empty ledger.
 * @evidence contracts/common.md#meaningful-documentation Separate native paragraphs explain discovery, cleanup and mandatory producer provenance; result members distinguish relative output-list paths from absolute output-to-source records without property acknowledgments.
 * @evidence contracts/portability.md#os-neutral-implementation Native path/identity helpers preserve lexical discovery separately from best-effort native source/cache coordinates. Cooperating directory locks serialize ownership mutations without pinning filesystem objects; the private output layout encodes distinct volume roots through native path operations rather than shell commands, and creates no link to or copy of a user file.
 * @evidence contracts/performance.md#efficient-algorithms Delegated config discovery, effective-options preparation and compilation precede native output inventory and provenance-shape inspection. Each nonempty entry lookup builds an EmitOwnershipIndex with record/path/identity costs; an empty inventory or unowned entry selects the additional checked build. No user file is linked or copied into the private layout, so preparation adds no per-entry work over the project's own directories.
 * @evidence contracts/performance.md#reuse-equivalent-work A context retains the accepted producer record and output inventory for lookup and transfer, without synthesizing ownership or re-reading producer observations. Lookup indexes are constructed per lookup. One original-request reader serves source-root selection, the profile and argument lowering within this context; changed lowered arguments and completed-emit provenance keep their separate observations. Checked fallback shares its own overlay reader within that build and then replaces the generation and recomputes the context profile.
 * @evidence contracts/performance.md#bound-retention-and-release-resources A returned context owns one claimed generation at the resolved cache coordinate. Later failures attempt relinquishment and recursive removal under its cooperative lock; cleanup errors are swallowed to preserve the initiating failure and can retain storage. Success transfers cleanupDir and runtimeCacheDir to the caller, while delegated compilers, identity contexts and construction failures retain their own lifecycle responsibilities.
 */
export declare function prepareExecution(entryFile: string, options?: TtscCommonOptions & {
    /** Explicit runtime/plugin cache path relative to the invocation directory. */
    cacheDir?: string;
    /** Explicit project config; absence discovers the entry's owning project. */
    project?: string;
    /** Internal cache key for more than one checked entry in this process. */
    runtimeCacheKey?: string;
    /** False bypasses persistent project emits while keeping normal execution. */
    runtimeCache?: boolean;
    /**
     * Leave each fresh runtime build to be parked when the run's directory
     * goes, instead of returning its publication for the caller to advance
     * while the program runs. A host that runs the program in its own process
     * advances nothing meanwhile, and a publication it held would keep every
     * other run needing the same build waiting until that host exits. A build
     * saved for parking releases its admission at once, and one a run already
     * waits for is stored before the program starts.
     */
    parkRuntimeBuilds?: true;
    /**
     * Called once the run directory exists, before the entry project builds, so
     * the caller can start work that runs beside that build.
     */
    onRuntimeDirectory?: (run: {
        /** The run's own directory. */
        processDir: string;
        /** The resolved runtime cache coordinate. */
        cacheDir: string;
        /** Current project-boundary guard for a system cache run. */
        canChangeRuntimeRun?: (directory: string) => boolean;
        /** Consumer roots shared with the runtime child and prebuild workers. */
        systemProjectRoots?: readonly string[];
        /** The runtime build store, when the persistent cache is on. */
        runtimeBuildCacheDir?: string;
        /** The orphan lowering store, whose parent is the run's cache root. */
        orphanCacheDir: string;
        /** The entry project's config and root. */
        tsconfig: string;
        projectRoot: string;
    }) => void;
}): {
    /** Claimed runtime generation whose cleanup ownership transfers to the caller. */
    cleanupDir: string;
    /** Native directory coordinate containing this preparation's emitted output. */
    emitDir: string;
    /** Emitted JavaScript file owned by the requested source entry. */
    entryFile: string;
    /** Resolved cache coordinate whose cooperative lock serializes run and clean. */
    runtimeCacheDir: string;
    /** Current project-boundary guard for a system cache run. */
    canChangeRuntimeRun?: (directory: string) => boolean;
    /** Consumer roots shared with the runtime child and prebuild workers. */
    systemProjectRoots?: readonly string[];
    /** Resolved directory coordinate holding the run when `project` is a link. */
    runtimeRunsDir: string;
    /** The build's record of its outputs, relative to `emitDir`. */
    outputs: readonly string[];
    /** True only for an admitted run-owned bundle rather than physical outputs. */
    bundledOutputs?: true;
    /** Compiler-observed absolute output paths and their contributing sources. */
    emittedSources: Readonly<Record<string, readonly string[]>>;
    /** Output-specific observed proof failures, without an ownership guarantee. */
    emittedSourceProofFailures?: Readonly<Record<string, string>>;
    /** Physical source-entry spelling used for emit ownership and Node loading. */
    entrySource: string;
    /** Selected config whose compiler and plugin policy produced the output. */
    tsconfig: string;
    /** Effective project module settings used to classify emitted runtime files. */
    moduleOptions: OwningModuleOptions;
    /**
     * The publications of the builds that compiled, in the order they ran, when
     * the runtime cache is on: the project build's, then an entry build's. The
     * caller advances them one after another while the program runs and parks the
     * rest before the run's output directory goes.
     */
    publications: readonly RuntimeBuildCache.Publication[];
    /** The runtime build store, whose retired parked builds a run deletes. */
    runtimeBuildCacheDir?: string;
    /** Where the run keeps its lowered orphan sources, under its cache root. */
    orphanCacheDir: string;
    /** Owning project's physical directory. */
    projectRoot: string;
    /** Physical source root whose relative paths are mirrored in the runtime emit. */
    rootDir: string;
};
