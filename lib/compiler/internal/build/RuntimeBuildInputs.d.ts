import type { TtscBuildResult } from "../../../structures/internal/TtscBuildResult";
import type { BuildExecution } from "./BuildExecution";
import type { RunBuildOptions } from "./RunBuildOptions";
/**
 * Prove runtime build inputs through the selected upstream compiler's read-only
 * effective configuration and source-selection commands. Repeating selection
 * discovers added roots and changed resolution candidates without guessing a
 * project boundary or treating workspace links as immutable dependencies.
 * Native plugin and descriptor observations add their independently replayed
 * input closure. Descriptor discovery can take different cold and warm paths;
 * its captured reads belong to result admission, while the resolved native
 * execution determines snapshot equivalence. Custom compiler overrides require
 * the physical identity of the installed package compiler; wrappers with
 * undisclosed external inputs stay fresh.
 *
 * @evidence contracts/common.md#principled-implementation The actual selected compiler defines effective options and source membership; content and physical identities cover that closure and package scopes, with separate native producer proof for checks.
 * @evidence contracts/common.md#clear-and-simple-design One factory supplies input capture, generation-owned descriptor proof and result admission to the runtime document store without changing normal build dispatch.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Incomplete descriptors, unsupported effectful compiler modes and unproved native producers and custom compilers without package authority use the existing fresh build rather than weakening diagnostics or substituting a compiler.
 * @evidence contracts/common.md#meaningful-documentation Native prose describes compiler-owned membership, workspace scope and independent plugin observations.
 * @evidence contracts/portability.md#os-neutral-implementation The selected executable receives native argv and cwd; source and package scopes use native physical paths and preserve lexical spellings without OS-wide case folding.
 * @evidence contracts/performance.md#efficient-algorithms Each snapshot runs two native membership/configuration queries and observes selected source/package metadata. The content owner reuses each file's hash under its own separable unchanged witness and reads only the files that moved; executable and declared host proofs retain their independent owners, and shared ancestor sets avoid repeated package-scope walks.
 * @evidence contracts/performance.md#reuse-equivalent-work A completed emit may be reused only for equal selected input snapshots and currently valid native witnesses; unsupported proof falls back to compilation.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Query buffers and path/hash records are call-local, with source/report bytes unbounded by this factory; the document store owns persistent byte limits and retention.
 */
export declare namespace RuntimeBuildInputs {
    /**
     * Construct the proof owners for one private runtime request.
     * Program-mutating transform hosts need their declared emit-input sidecar.
     * Check hosts need their declared observation protocol and complete
     * descriptor discovery; no-plugin builds use the actual compiler's
     * source/configuration selection directly. Custom selections are reusable
     * only when they name that same package-backed compiler.
     *
     * @evidence contracts/common.md#principled-implementation Eligibility requires a private emitting request, complete descriptor selection and supported check witnesses; captures bracket content identities and native source selection, and result admission requires complete emitted-source ownership.
     * @evidence contracts/common.md#clear-and-simple-design Capture owns current selection, record conservatively merges original descriptor observations into the fresh generation, and admission replays its complete proof. Missing or conflicting declarations stay unavailable.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Native transforms without complete emit observations and arbitrary external-code or profiling modes decline reuse rather than inventing input completeness. Custom compiler overrides need matching installed package identity, including inherited dependency hints; the original build remains the fallback.
     * @evidence contracts/common.md#meaningful-documentation Native prose states current producer support and private-runtime scope, including why fresh transformation remains necessary.
     * @evidence contracts/portability.md#os-neutral-implementation Source and package observations use native paths and bracketed byte reads, and upstream probes use the original compiler working directory and argv without shell composition.
     * @evidence contracts/performance.md#efficient-algorithms Capture performs two upstream queries, executable proofs and one metadata request per selected path with one physical resolution per directory; a file whose proof moved adds its own byte hashing. Unique ancestor/path sets bound duplicate scope work, and admission replays recorded native inputs.
     * @evidence contracts/performance.md#reuse-equivalent-work Equal deterministic snapshots retain compiler arguments, versions, content, scope manifests, resolved native plugins and the environment variables their processes read (runtimeBuildEnvironment), never the whole environment. Descriptor reads are validated currently and captured with the fresh result for later admission, so discovery-cache temperature changes no execution key; graph and host witnesses separately gate reuse.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The resolved context and closures belong to one build; each capture releases local source and native-output buffers on return, with no resident process or historical map retained.
     */
    function create(options: RunBuildOptions, execution: ReturnType<typeof BuildExecution.resolveExecutionContext>): {
        capture: () => string | undefined;
        admit: (result: TtscBuildResult, emitDir: string) => boolean;
        record: (result: TtscBuildResult) => TtscBuildResult;
        identity?: () => string | undefined;
        beforeBuild?: () => ((output: string, status: number) => void) | undefined;
        parked?: () => unknown;
        recordSteps?: (fresh: TtscBuildResult) => Generator<void, TtscBuildResult>;
        replaySteps?: (result: TtscBuildResult, emitDir: string, first?: readonly string[]) => Generator<void, string | undefined>;
        recordParked?: (fresh: TtscBuildResult, state: unknown) => TtscBuildResult;
        replay?: (result: TtscBuildResult, emitDir: string, first?: readonly string[]) => string | undefined;
        environmentValue: (name: string) => string | undefined;
    } | undefined;
}
