import type { ITtscParsedProjectConfig } from "../../structures/internal/ITtscParsedProjectConfig";
import type { RunBuildOptions } from "./build/RunBuildOptions";
/**
 * Compiler destinations and artifact translation for a single in-memory API
 * request. Native options retain distinct JavaScript, declaration, bundle and
 * incremental coordinates while all actual writes belong to one private tree.
 *
 * @evidence contracts/common.md#principled-implementation Destination translation and returned-artifact translation share one inverse mapping, preserving original public paths while native writes use private paths.
 * @evidence contracts/common.md#clear-and-simple-design This namespace groups one API output policy; shared build execution consumes its destination record without owning API artifact keys.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Compiler-supported destinations are used instead of foreign filesystem interception or deleting caller artifacts after a write.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes private actual writes from public artifact locations; operation comments document relative map and incremental path ownership.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The namespace groups operations; its path-owning members document the native boundary.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace chooses no processing strategy independent of its members.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The namespace retains no shared computation.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The API call owns the private directory lifetime.
 */
export declare namespace PrivateCompilerOutput {
    /**
     * Relocate each compiler destination independently. Directory mappings retain
     * the compiler's per-source layout; exact mappings keep bundle and
     * incremental names independent of that layout. A private explicit build-info
     * path avoids inferred paths above outDir for deeply nested rootDir values.
     * Independent checks use another state file so diagnostic recovery cannot
     * overwrite or masquerade as an emitted API artifact. Only a newly added
     * outDir needs private root pinning. Relocating a configured outDir retains
     * native inferred layout and its configuration diagnostics.
     *
     * @evidence contracts/common.md#principled-implementation Separate native destinations have inverse mappings to original artifact locations. Only originally source-adjacent emission receives root pinning; configured outDir retains native inferred layout and diagnostics. Inferred state follows pinned outputpaths.GetBuildInfoFileName config/rootDir/outDir rules; explicit private state prevents upward escapes and independent checks use a separate non-artifact destination.
     * @evidence contracts/common.md#clear-and-simple-design One request-local mapping joins destination selection and artifact translation, preserving bundle/declaration distinctions at the API boundary.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Output destination options preserve incremental checking and separate bundle/declaration output instead of disabling them or cleaning caller paths after publication.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains path ownership, independent output kinds and why inferred incremental metadata needs an explicit private location.
     * @evidence contracts/portability.md#os-neutral-implementation Node path resolution and relative paths preserve native volume boundaries and separators; protocol text normalizes host separators only.
     * @evidence contracts/performance.md#efficient-algorithms At most four destination mappings are allocated. Native path resolution, root-relative inference and each inverse lookup operate on a bounded number of path strings and cost their actual text lengths; no caller tree is traversed.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each request observes new compiler input and owns its output; no cross-request result cache is introduced.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Mapping and returned text are request-local data; compileProjectInMemory owns acquisition and finally removal of the private tree.
     */
    function create(project: ITtscParsedProjectConfig, directory: string): {
        /** Compiler destinations used only within the owning temporary tree. */
        destinations: NonNullable<RunBuildOptions["privateOutputDestinations"]>;
        /** Pin layout only when adding an outDir to an originally adjacent emit. */
        pinInferredRootDir: boolean;
        /** Map a captured native output path back to its original artifact location. */
        originalPath: (file: string) => string;
    };
    /**
     * Return all captured compiler artifacts at their original API keys. Source
     * maps without compiler-owned sourceRoot/mapRoot need their relative sources
     * re-based from the private destination to the original destination. Explicit
     * roots already give sources their independent compiler-defined base. Only
     * the final compiler map trailer is translated; similar authored text inside
     * a multiline literal remains source text.
     *
     * Build information is identified by its selected path, including arbitrary
     * extensions. Recovery-only state is excluded by path; actual emitted state
     * remains an artifact even when the compiler also reports errors.
     *
     * @evidence contracts/common.md#principled-implementation Inverse destination mapping restores original keys as own data properties, including names inherited from Object.prototype. Maps without explicit sourceRoot/mapRoot rebase source paths through their private and original directories, preserving remote URLs and the pinned native generator's raw file-URL convention for different Windows roots without percent decoding filename data. Build-info source/option paths rebase similarly while special library names remain compiler identifiers. Only the separate check/recovery state is omitted; actual emission state and partial outputs remain captured.
     * @evidence contracts/common.md#clear-and-simple-design One request-local mapping joins destination selection and artifact translation, preserving bundle/declaration distinctions at the API boundary.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Output destination options preserve incremental checking and separate bundle/declaration output instead of disabling them or cleaning caller paths after publication.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains path ownership, independent output kinds and why inferred incremental metadata needs an explicit private location.
     * @evidence contracts/portability.md#os-neutral-implementation Node path resolution and relative paths preserve native volume boundaries and separators; protocol text normalizes host separators only.
     * @evidence contracts/performance.md#efficient-algorithms The iterative walk visits E private directory entries, sorts F file paths with path-text comparison costs and reads B emitted bytes once. Map/state JSON parsing, translation and serialization cost their actual text and record sizes; retained output grows with B and the path keys.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each request observes new compiler input and owns its output; no cross-request result cache is introduced.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Mapping and returned text are request-local data; compileProjectInMemory owns acquisition and finally removal of the private tree.
     */
    function read(project: ITtscParsedProjectConfig, directory: string, originalPath: (file: string) => string, buildInfoFile?: string, diagnosticState?: string): Record<string, string>;
}
