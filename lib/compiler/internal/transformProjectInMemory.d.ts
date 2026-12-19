import type { ITtscCompilerContext } from "../../structures/ITtscCompilerContext";
import type { ITtscCompilerTransformation } from "../../structures/ITtscCompilerTransformation";
import type { TtscBuildResult } from "../../structures/internal/TtscBuildResult";
import { ResidentTransformChannel } from "./ResidentTransformChannel";
/**
 * Transform a project and capture TypeScript source output in memory.
 *
 * When no plugins are configured the native path spawns the native ttsc
 * compiler host (`cmd/ttsc api-transform`) which returns a JSON map of
 * transformed TypeScript sources. When plugins are present:
 *
 * 1. Check-stage plugins run first and stop on a nonzero accumulated status. A
 *    linked check instead runs on the transform host's Program before the
 *    transform hooks execute.
 * 2. If there are no transform-stage plugins the host is used as the transformer.
 * 3. If transform plugins exist they are dispatched through the shared-host binary
 *    with linked plugins passed via `TTSC_LINKED_PLUGINS_JSON`.
 *
 * Explicit unavailable-observation reports survive every lane so consumers can
 * use a fresh successful result while withholding reuse. They cannot excuse a
 * content or physical witness that changed or conflicted across stages.
 * Environment variables read by the check and transform stages are unioned into
 * `environmentInputs`. Opted-in checks supply their same-generation
 * observations through a private sidecar on failure as well as success. A later
 * transform cannot restore a check's rejected proof or replace it with an
 * unavailable-input exemption. Other check hosts retain their existing
 * descriptor and declared-input observation contract rather than inheriting the
 * driver's protocol.
 *
 * Given a line to the calling thread's resident transform hosts, a shared host
 * that declares `residentTransform` answers the transform stage from a resident
 * `transform-serve` process instead of a new `transform` process; its answer is
 * the command's own status and output, so the result does not change.
 *
 * @param options Compiler context of the transform.
 * @param resident Line to the resident hosts, from a transform worker.
 * @returns A `{ result, typescript }` pair where `typescript` maps output paths
 *   to their transformed TypeScript source text, and `pluginSources` the state
 *   of every Go source directory the plugins supplied to their binaries.
 * @evidence contracts/common.md#principled-implementation An admitted linked check uses the utility host's transform Program. Other checks keep their own binaries. Witness revalidation preserves losses and conflicts across all producing stages.
 * @evidence contracts/common.md#clear-and-simple-design One router composes built-in and plugin-backed transforms; envelope parsers, environment construction, proof merging and negative-only observation limits have separate shared helpers.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing input proof cannot be repaired by a postcompile baseline; conventional deferred config reads accept only the actual native consumer's proof, while malformed required TypeScript output is a protocol error.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe transform lanes and stage ordering; separated result members distinguish output, advisory graph/dependency data, evaluation witnesses and unstable source markers under documentation guidance.
 * @evidence contracts/performance.md#efficient-algorithms Stage filtering, declared-input Sets and proof maps scale with plugin/input counts; merged paths are sorted with path-text comparison costs. Each stage can rehash/re-realpath declared inputs, serialize plugin/config records and parse complete output; discovery, native capability probes, source builds and child execution remain delegated costs of this call. The invocation snapshot adds full captured-population parsing and dirty document encoding/writes per native stage. No byte/work ceiling or measured dominant-cost ranking is asserted.
 * @evidence contracts/performance.md#reuse-equivalent-work Descriptor/source discovery precedes snapshot allocation so invocation-private paths do not vary its environment cache identity. Source-plugin artifacts are shared by their owning loader; this transform intentionally produces a current generation and gives downstream consumers the graph, source states and host witnesses required to qualify reuse.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources This router retains discovery records, per-stage proof maps and accumulated diagnostics/output until synchronous stage completion, then transfers the returned envelope. The invocation coordinator attempts identity-checked snapshot removal and propagates or aggregates removal failure. Other native capture/observation owners attempt their own cleanup; suppressed cleanup failures and descendant release remain unconfirmed where those owners do not join them. Artifact-cache retention belongs to the builder, and no stage timeout or input/output byte ceiling is supplied here.
 *
 * @evidence contracts/portability.md#os-neutral-implementation Native paths remain filesystem coordinates, child argv are arrays, and environment helpers preserve Windows key equivalence and explicit Node/tsgo/config anchors without shell parsing or native method patching.
 */
export declare function transformProjectInMemory(options: ITtscCompilerContext, resident?: ResidentTransformChannel.IEnd): {
    /** Optional plugin-reported per-file dependencies used as advisory inputs. */
    dependencies?: Record<string, string[]>;
    /** Files for which the producer declares dependency reporting complete. */
    dependenciesComplete?: string[];
    /** Environment variables the native plugins read, with the value or null. */
    environmentInputs?: Record<string, string | null>;
    /** Compiler reference graph with its independently recorded input proof. */
    graph?: ITtscCompilerTransformation.IReferenceGraph;
    /**
     * Discovery projections of the host inputs plugin discovery alone read
     * (`ITtscCompilerTransformation.ISuccess.discoveryManifestProjections`).
     */
    discoveryManifestProjections?: Record<string, string>;
    /** Evaluation-time raw-content or unavailable-state host witnesses. */
    hostInputHashes?: Record<string, string | null>;
    /** Evaluation-time native targets under exact host-input spellings. */
    hostInputRealpaths?: Record<string, string | null>;
    /** Explicitly unavailable observations; changed proven inputs are not excused. */
    hostInputProofFailures?: Record<string, "observation-unavailable">;
    /** Universal host paths whose proof downstream reuse must validate. */
    hostInputs?: string[];
    /** Source states of Go plugins that produced this generation. */
    pluginSources?: Record<string, string>;
    /** False withdraws complete observation authority; absence asserts nothing. */
    observationsComplete?: false;
    /** A later plugin load must re-establish its generated Go workspace. */
    workspaceReplayRequired?: true;
    /** Retained workspace metadata for watch qualification. */
    workspaceInputs?: ITtscCompilerTransformation.ISuccess["workspaceInputs"];
    /** Compiler diagnostics and native process outcome. */
    result: TtscBuildResult;
    /** Optional per-output maps that refer only to returned TypeScript texts. */
    sourceMaps?: Record<string, ITtscCompilerTransformation.ISourceMap>;
    /** Required transformed TypeScript text under compiler output keys. */
    typescript: Record<string, string>;
    /** Sources the producer identifies as unsuitable for stable reuse. */
    volatile?: string[];
};
