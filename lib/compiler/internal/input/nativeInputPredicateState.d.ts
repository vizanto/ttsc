import type fs from "node:fs";
import type { ITtscCompilerTransformation } from "../../../structures/ITtscCompilerTransformation";
/** Native contributor kinds retain their producer's version-one byte codec. */
type Kind = NonNullable<ITtscCompilerTransformation.IInputObservation["nativePredicates"]>[number]["kind"];
/**
 * Observe one native predicate's current byte digest and physical target.
 *
 * This is the common current-state owner for replay and key baselines. It does
 * not certify producer identity stability or an atomic filesystem snapshot.
 * Optional callbacks preserve replay's early identity refusal and existing
 * diagnostic facts without adding filesystem queries. A baseline phase can
 * supply the raw bytes it already read; replay reads through the filesystem.
 *
 * @evidence contracts/common.md#principled-implementation Exact version-one file, optional-file, entry and directory encodings preserve native byte and link semantics independently of compiler text and accessible listings. Failed capabilities and non-absence errors decline the observation.
 * @evidence contracts/common.md#clear-and-simple-design One kind-dispatched observer owns the shared encoding. Replay owns producer comparison and tracing; baseline capture owns its two independent phases.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Current bytes and metadata establish the result, never a producer's expected digest or a fixture name. Missing state is represented only after a native absence error.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes current observation from producer stability and explains the optional comparison/diagnostic boundary.
 * @evidence contracts/portability.md#os-neutral-implementation Supplied platform and native operations preserve raw POSIX names and link text, and Windows UTF-8 name/link encoding, under the producer codec. No OS-name assumption establishes physical equality.
 * @evidence contracts/performance.md#efficient-algorithms File predicates hash observed bytes; directory predicates encode and byte-sort returned names/kinds/link text without child-content or unrelated-tree reads. Costs include returned bytes, comparisons and native metadata; callbacks consume already observed scalars.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This current observation owns no cache; callers control independent phase or generation reuse.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Buffers and metadata are synchronous call-local values. No handle, task or historical state survives the call.
 */
export declare function nativeInputPredicateState(file: string, kind: Kind, filesystem: {
    platform?: NodeJS.Platform;
    lstat(file: string): fs.BigIntStats;
    stat(file: string): fs.Stats;
    realpath(file: string): string;
    readFile(file: string): Buffer;
    readdir(file: string): fs.Dirent[];
    readdirRaw?(file: string): Iterable<fs.Dirent<Buffer>>;
    readlink?(file: string | Buffer): Buffer;
}, callbacks?: {
    readFile?: () => Buffer;
    realpath?: (value: string | null) => boolean;
    refuse?: (stage: string, error?: unknown) => void;
}): {
    digest: string;
    realpath: string | null;
} | undefined;
export {};
