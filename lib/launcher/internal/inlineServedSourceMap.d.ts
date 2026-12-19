/**
 * Rewrite a recognized trailing source-map line comment to inline metadata,
 * anchoring native source paths to file URLs while preserving qualified URLs. A
 * supplied single-source anchor overrides its map entry; this is lexical
 * attribution rather than a check that the referenced source exists.
 *
 * Ttsx runs tsgo-built JavaScript under the ORIGINAL `.ts` source URL. When the
 * owning tsconfig emits external maps, their relative URL belongs to the emit
 * directory rather than the served source URL. Reading and embedding metadata
 * avoids that relative lookup after temporary emits are removed. Actual Node,
 * coverage-tool, debugger and editor interpretation remains their boundary.
 *
 * Re-inlining supported normalized string-source maps under the same source
 * anchor preserves the rewritten bytes. This adapter does not validate every
 * source-map semantic shape or authenticate a cross-process cache population.
 *
 * Reuse requires unchanged served text, source anchor, map location and map
 * bytes. The module cache retains at most 128 recent entries; individual map
 * sizes are not capped. Only actual trailing line comments are rewritten.
 * Strings, templates and regular-expression contents cannot supply a directive;
 * unsupported lexical input is left for the runtime loader to diagnose.
 *
 * @param source - The emitted JavaScript text served under the source URL.
 * @param emittedFile - On-disk path of the emitted `.js`, used to find its map.
 * @param sourceFile - Real path of the `.ts` source the emit was built from.
 * @param compilerEmitted - The text is a runtime emit, whose producer always
 *   writes its own source-map directive as the last line. That line is then a
 *   real comment without lexing the whole module, which every served module
 *   paid on every run (samchon/ttsc#1852).
 * @evidence contracts/common.md#principled-implementation Acorn comment boundaries distinguish a real trailing directive from literal contents. Metadata uses supplied lexical anchors; parse failures, non-object maps, invalid index sections and unsupported lexical input retain the source. This is not complete source-map schema validation.
 * @evidence contracts/common.md#clear-and-simple-design The serve boundary coordinates input-equivalent reuse, while helpers separate URL decoding, file reading and source anchoring; external map validity is checked before returning cached JavaScript.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Canonical sibling-map fallback follows compiler emit layout and missing-map removal addresses a dangling reference; no cached filename alone substitutes for current source or map contents.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain source-URL execution, idempotence, cache equivalence and retention limits; parameters distinguish emitted and original-source paths.
 * @evidence contracts/portability.md#os-neutral-implementation Node path resolution supplies native emitted coordinates to the selected physical or bundled reader, and pathToFileURL encodes source paths; qualified map URLs retain protocol identity without filesystem case rewriting.
 * @evidence contracts/performance.md#efficient-algorithms Work includes regex matching, optional full-source Acorn lexing, delegated map reads, JSON/base64 conversion and recursive section/source normalization with path-text costs. No universal linear-time or depth bound is asserted. Equal-source entries reuse lexical recognition; matching entries avoid rewriting after current map-data validation.
 * @evidence contracts/performance.md#reuse-equivalent-work Absolute native locations capture cwd-sensitive emitted/source anchors, while exact source text shares lexical recognition. Freshly read JSON and the location it came from validate the rewrite, so moving a map or editing it invalidates the previous result.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The module owns a 128-entry insertion-ordered LRU and evicts its oldest entry after a miss; retained bytes still depend on individual source/map sizes, and process exit releases the remaining cache.
 */
export declare function inlineServedSourceMap(source: string, emittedFile: string | undefined, sourceFile: string | undefined, readFile?: (file: string) => string | null, compilerEmitted?: boolean): string;
