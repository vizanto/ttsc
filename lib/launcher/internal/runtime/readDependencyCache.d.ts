import { DependencyBuildGeneration } from "./DependencyBuildGeneration";
import { RuntimeProjectMarker } from "./RuntimeProjectMarker";
/**
 * Reuse a dependency another process (or an earlier import) already built.
 *
 * The marker selects one generation, then a native walk or an explicitly marked
 * bundle's validated inventory checks for JavaScript presence. With cooperative
 * publication, noncolliding ids and retained immutable generations, replacement
 * builds leave the previous marker's directory available until marker
 * replacement. These sequential reads do not pin an artifact snapshot or
 * authenticate its current bytes.
 *
 * Unreadable, malformed or incomplete markers are cache misses and leave
 * rebuilding to the dependency-build owner.
 *
 * Markers without the producer's emit-provenance record shape are historical
 * misses even when output filenames resemble the requested source. Shape
 * validation preserves supplied observations; it does not authenticate their
 * producer or establish current artifact integrity.
 *
 * @evidence contracts/common.md#principled-implementation Metadata and provenance shape checks select one JavaScript-bearing generation under cooperative publication/retention premises; malformed or legacy records are misses without reconstructing membership from filenames or authenticating supplied observations.
 * @evidence contracts/common.md#clear-and-simple-design Marker decoding, generation selection and the built-project result form one read boundary; module-option projection and physical identity use their shared owners.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing historical module, output or emitted-source fields trigger owning rebuild rather than guessing emit format or reconstructing source membership from a stem.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs distinguish sequential marker/presence reads and cooperative publication from artifact or producer authentication, and explain historical misses and root context.
 * @evidence contracts/portability.md#os-neutral-implementation Native fs and generation path construction preserve platform spelling; the source root uses the shared filesystem-identity resolver with its documented best-effort fallback.
 * @evidence contracts/performance.md#efficient-algorithms Reading/parsing costs uncapped marker bytes; output and provenance checks process entries and native path text. Physical emit walks stop at the first JavaScript file; explicit bundles validate their range index and stream the bounded body through a fixed buffer before projecting names. Root resolution adds delegated native identity work.
 * @evidence contracts/performance.md#reuse-equivalent-work The caller supplies the computed cache directory; ensureProjectBuilt memoizes success/failure by that directory, including selected compiler identity, while a miss reaches build admission. This reader validates current marker shape and presence each invocation but does not independently authenticate producer records, immutable retention or the caller's cache-key equivalence.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Marker text, decoded metadata, validation pairs and native-walk/context temporaries are call-local; returned arrays/records escape to the caller's build cache. Synchronous reads retain no handle here, while the caller owns cached metadata and generation storage lifetime; this reader imposes no historical quota or artifact-release policy.
 */
export declare function readDependencyCache(cacheDir: string, metaPath: string, canChange?: (directory: string) => boolean): DependencyBuildGeneration.BuiltProject | null;
/**
 * The managed generation check shared by dependency cache reads and runtime
 * publication.
 *
 * @evidence contracts/common.md#meaningful-documentation The reader explains historical cache misses and cooperative publication; the generation check identifies the copied marker exception.
 * @evidence contracts/common.md#principled-implementation Managed reads and publication share the generation's directory ownership and copied-marker checks.
 * @evidence contracts/common.md#clear-and-simple-design The check groups native path qualification and copied-marker validation with the cache reader that needs them.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A project marker in managed output needs an observed compiler source and matching byte observations; a filename is insufficient.
 * @evidence contracts/portability.md#os-neutral-implementation Directory containment and native identity use platform paths and the shared filesystem witness.
 * @evidence contracts/performance.md#efficient-algorithms Clean managed directories take the shared guard's fast path; copied markers require walking the affected ancestors and comparing observed JSON files.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Observations are current at each call because the caller can publish, move or discard a generation between reads.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Path and marker observations are synchronous and call-local; the namespace holds no handles or build generations.
 */
export declare namespace readDependencyCache {
    /**
     * Qualify a selected generation, including any JSON markers copied by its
     * compiler.
     */
    function canUseEmit(emitDir: string, directory: string, emittedSources: Readonly<Record<string, readonly string[]>>, canChange?: (directory: string) => boolean, emittedProjectMarkers?: RuntimeProjectMarker.Proofs): boolean;
}
