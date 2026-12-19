import type { ITtscCompilerDiagnostic } from "../../structures/ITtscCompilerDiagnostic";
import type { ITtscCompilerTransformation } from "../../structures/ITtscCompilerTransformation";
/**
 * Parse the JSON envelope written by the native transform host to stdout.
 *
 * The `typescript` field must be a `Record<string, string>`. Any other shape is
 * treated as a protocol error with a specific source-shape message. JSON parse
 * errors instead report the captured stderr, or stdout when stderr is empty.
 *
 * The optional `dependencies`, `dependenciesComplete`, `graph`, `sourceMaps`,
 * and `volatile` fields (see `ITtscCompilerTransformation`) are forwarded when
 * well-formed; entries that do not match the expected shape are dropped rather
 * than failing the transform. The fields are advisory invalidation metadata,
 * not output.
 *
 * Source-keyed records retain literal keys, including names inherited by
 * ordinary JavaScript objects, as enumerable own data properties.
 *
 * Dropping a malformed `dependenciesComplete` member is the safe direction on
 * purpose: an unlisted file keeps the sound host-owned bound, so a garbled
 * declaration costs over-invalidation, never a stale output.
 *
 * Observation limits have a stricter protocol: completeness is only explicit
 * false, and per-input reasons require absolute native paths and the supported
 * unavailable reason. Invalid limit metadata fails instead of becoming an
 * exemption; omission asserts no completeness. Recorded environment reads are
 * strict too: dropping a malformed entry would hide an input, so a malformed
 * `environmentInputs` section fails the response.
 *
 * @evidence contracts/common.md#principled-implementation Required source output is decoded as an object of strings; advisory members are retained only by their declared shape with literal source keys stored as own data properties, while malformed observation exemptions fail rather than authorize reuse.
 * @evidence contracts/common.md#clear-and-simple-design This decoder owns the wire shape independently of process execution and proof revalidation; private helpers validate the distinct optional sections.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing or malformed source output is never synthesized; omission of optional metadata cannot create observation authority.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs distinguish source-shape errors from JSON error context and explain advisory filtering, literal source-key retention and stricter observation limits; returned fields distinguish source text from producer claims.
 * @evidence contracts/portability.md#os-neutral-implementation Host proof paths use native path.isAbsolute and path.resolve; graph keys retain compiler spellings. Decoding opens no file or process and applies no platform case folding.
 * @evidence contracts/performance.md#efficient-algorithms JSON decoding and bounded section scans take time and request space linear in envelope bytes, keys and list members; Object.keys emptiness checks add linear scans without changing that bound, and predicate consistency checks inspect fixed fields without rereading directory-list members.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each captured producer response is independently decoded; the function retains no result or validity proof for later requests.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Decoded records are request-owned and transfer to the caller; no response history, watcher or native handle survives in the decoder.
 */
export declare function parseNativeTransformOutput(
/** Captured standard output containing the native JSON envelope. */
stdout: string, 
/** Captured standard error used when no JSON response can be decoded. */
stderr: string): {
    /** Advisory per-file dependency lists. */
    dependencies?: Record<string, string[]>;
    /** Files the producer declares dependency-complete. */
    dependenciesComplete?: string[];
    /** Diagnostic entries reported by the native response. */
    diagnostics: ITtscCompilerDiagnostic[];
    /** Environment variables the plugins read, with the value or null. */
    environmentInputs?: Record<string, string | null>;
    /** Advisory compiler graph and its recorded witnesses. */
    graph?: ITtscCompilerTransformation.IReferenceGraph;
    /** Raw-content or unavailable-state host witnesses. */
    hostInputHashes?: Record<string, string | null>;
    /** Native physical-target or unavailable-state host witnesses. */
    hostInputRealpaths?: Record<string, string | null>;
    /** Explicit reports that host observation was unavailable. */
    hostInputProofFailures?: Record<string, "observation-unavailable">;
    /** Host input paths whose proof must be checked by the caller. */
    hostInputs?: string[];
    /** Explicit false withdraws complete observation authority. */
    observationsComplete?: false;
    /** Validated maps for returned TypeScript source texts. */
    sourceMaps?: Record<string, ITtscCompilerTransformation.ISourceMap>;
    /** Required transformed TypeScript source texts. */
    typescript: Record<string, string>;
    /** Producer-selected sources unsuitable for stable reuse. */
    volatile?: string[];
};
/**
 * Normalize the optional `graph` envelope section with the same tolerance as
 * `dependencies`: non-object sections are dropped, empty source keys and edge
 * entries that are not arrays are dropped, and non-string list members are
 * filtered. Empty arrays remain as graph nodes because leaf membership binds
 * compiler input proof. A section carrying nothing usable collapses to
 * `undefined`.
 *
 * Optional resolver-input members are left off when empty. A consumer that
 * narrows on their declared optional types therefore sees the same shape from
 * the decoded envelope and the wire.
 *
 * @evidence contracts/common.md#principled-implementation Normalized adjacency preserves leaf membership while optional resolver, content, physical and predicate reports retain their distinct proof meanings. Malformed predicate reports carry explicit failures; decoding supplies observations rather than current-state or completeness authority.
 * @evidence contracts/common.md#clear-and-simple-design One graph decoder composes the existing list, map and predicate decoders and omits absent optional channels. Native capture and later generation validation remain separate owners.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No source read, new Program or guessed witness repairs unavailable data. Empty unusable sections remain absent, conflicting predicate observations remain failures, and the compiler case policy comes only from an actual boolean report.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state tolerant graph normalization, leaf retention and optional channel shapes, separating wire decoding from behavioral acceptance.
 * @evidence contracts/performance.md#efficient-algorithms Decoding enumerates the supplied graph maps and lists, copies accepted members and normalizes predicate records. Work includes their field/path/value bytes and delegated native-path text checks, with temporary entry arrays and output maps proportional to accepted and inspected populations; no payload ceiling is imposed here.
 * @evidence contracts/performance.md#reuse-equivalent-work Each call decodes its supplied wire record without retaining a previous answer. Recorded witnesses transfer unchanged in meaning to the generation consumer, which separately proves whether the actual inputs still match.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Temporary enumeration arrays and parsed maps are call-owned; the returned DTO transfers to its caller without a historical cache, descriptor or task. The input wire value remains caller-owned and no byte or member cap is added.
 * @evidence contracts/portability.md#os-neutral-implementation Logical graph keys retain compiler protocol spelling; delegated physical/predicate decoding uses native path validation, and reported case policy is preserved rather than inferred from the OS. Decoding performs no filesystem observation or fixture-specific path substitution.
 */
export declare function parseReferenceGraph(value: unknown): ITtscCompilerTransformation.IReferenceGraph | undefined;
/**
 * Parse path-keyed predicate observations and retain malformed entries as
 * failures. The native compile envelope's complete observation population uses
 * the same predicate grammar as a graph's, so it is parsed here too.
 *
 * @evidence contracts/common.md#principled-implementation Each entry is admitted only when every member it carries has the predicate grammar; a malformed or self-contradictory entry is reported as a failure under its key instead of being dropped, so a consumer cannot mistake a partial population for a complete one.
 * @evidence contracts/common.md#clear-and-simple-design One parser serves the graph section and the complete population, which share one wire shape.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No member is defaulted or repaired; an empty key is skipped because it names no path.
 * @evidence contracts/common.md#meaningful-documentation The prose states both producers and the retained-failure rule.
 * @evidence contracts/portability.md#os-neutral-implementation Keys stay the producer's spellings; physical paths inside predicates must be absolute under the host's native grammar.
 * @evidence contracts/performance.md#efficient-algorithms One pass over E entries with constant work per predicate member.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Decoding supplied data coordinates no shared work.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned records belong to the caller; nothing is retained.
 */
export declare function parseGraphInputObservations(value: unknown): {
    failures?: Record<string, string>;
    observations?: Record<string, ITtscCompilerTransformation.IInputObservation>;
};
