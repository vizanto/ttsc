import type { loadProjectPlugins } from "../../../plugin/internal/load/loadProjectPlugins";
import type { ITtscLoadedNativePlugin } from "../../../structures/internal/ITtscLoadedNativePlugin";
import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
import type { BuildExecution } from "./BuildExecution";
import type { RunBuildOptions } from "./RunBuildOptions";
import type { WatchInputPublication } from "./WatchInputPublication";
/**
 * Select workspace transform chains before invoking the emitter. A checked
 * Program already supplies its source list. Otherwise, only a project whose
 * source root can reach another package needs a compiler listing. The invoking
 * project's tsconfig governs compiler options and Program membership; each
 * sibling workspace package contributes only its file-scoped emit hooks on that
 * one Program. Unsupported owners (such as whole-Program or preamble hooks)
 * keep the entry chain.
 *
 * @evidence contracts/common.md#principled-implementation Physical pnpm membership and the nearest config select each owner's plugin chain while the invoking project owns compiler options and Program membership. The driver validates hook kinds and source coverage before any write.
 * @evidence contracts/common.md#clear-and-simple-design One plan serves watch and one-shot emit. The loader resolves each project's plugins in its own context and links the union once.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Compiler membership and registered hook kinds govern eligibility independently of plugin names.
 * @evidence contracts/common.md#meaningful-documentation The prose identifies discovery, admission and fallback.
 * @evidence contracts/portability.md#os-neutral-implementation Absolute native paths preserve the compiler spelling alongside physical package identity.
 * @evidence contracts/performance.md#efficient-algorithms One directory cache, owner map and registration map serve each invocation. An unrestricted root can reach the workspace root from a child package without listing candidates. At the workspace root, bounded discovery can rule out a compiler listing even with forwarded options.
 * @evidence contracts/performance.md#reuse-equivalent-work The check supplies membership when available and one registration can serve multiple owners with distinct entry options.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Classifications expire with the build. Persistent descriptor and binary reuse belongs to the source loader.
 */
export declare namespace WorkspaceTransformPlan {
    type Execution = ReturnType<typeof BuildExecution.resolveExecutionContext>;
    type Load = ReturnType<typeof loadProjectPlugins>;
    type Publish = NonNullable<RunBuildOptions["onWorkspaceSources"]>;
    type Owner = Pick<Load, "workspace" | "hostInputs" | "hostInputHashes" | "hostInputRealpaths" | "compilerTarget" | "project" | "descriptorReadsDeclared" | "discoveryInputsComplete" | "observationsComplete" | "workspaceReplayRequired">;
    interface Operations {
        files?: readonly string[];
        sources(): readonly string[];
        build(options: RunBuildOptions, execution: Execution, compilers: readonly ITtscLoadedNativePlugin[]): TtscBuildResult;
        load(tsconfig: string, publish?: Publish): WatchInputPublication.Sequence<Owner>;
    }
    /**
     * Return undefined when the ordinary upstream emitter owns this build.
     *
     * @evidence contracts/common.md#principled-implementation Uses the actual owner descriptors before invoking the compiler. The driver can reject an incomplete plan before writing.
     * @evidence contracts/common.md#clear-and-simple-design Every bypass delegates to the same original build or upstream fallthrough.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A disabled plugin load cannot acquire an owner or start another compiler.
     * @evidence contracts/common.md#meaningful-documentation The result distinguishes upstream fallthrough from a completed compiler action.
     * @evidence contracts/portability.md#os-neutral-implementation Temporary paths are selected outside the project and removed on success and failure.
     * @evidence contracts/performance.md#efficient-algorithms Each participating owner loads once. Repeated source registrations are indexed by physical source.
     * @evidence contracts/performance.md#reuse-equivalent-work The existing utility binary serves all covered sources. Only new libraries require one combined link.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The plan file is deleted on exit. One validated admission per watched execution survives until its replacement or release.
     */
    export function emit(options: RunBuildOptions, execution: Execution, compilers: readonly ITtscLoadedNativePlugin[], operations: Operations): WatchInputPublication.Sequence<TtscBuildResult | undefined>;
    export {};
}
