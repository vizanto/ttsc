/**
 * Restore compiler-error transport while retaining shared and circular data.
 *
 * The serializer supplies a finite data graph with JSON-pointer reference
 * markers. All nodes are allocated before their fields are connected, so
 * forward references and circular causes require no recursive restoration.
 * Literal-object envelopes distinguish source metadata from generated markers;
 * their bodies remain data even when they have a marker's exact field shape.
 * Tagged exceptional values and accessor descriptions remain descriptions; this
 * receiver does not execute accessors or manufacture their values.
 *
 * @evidence contracts/common.md#principled-implementation Allocating the serialized graph before linking its fields preserves shared causes and aggregate members instead of turning reference markers into unrelated errors. Exact marker shapes and identified literal bodies keep user metadata distinct from generated references. The root and Error-shaped causes or aggregate members acquire Error prototypes; ordinary outcome objects retain their data representation.
 * @evidence contracts/common.md#clear-and-simple-design One iterative discovery, allocation and linking sequence shares a source-node map and the serializer's pointer spellings.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Actual reference targets supply error data; messages do not guess ownership or replace unresolved native outcomes. Exceptional-value and accessor tags remain explicit diagnostic data.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains finite serialized inputs, forward/circular references and preserved tagged descriptions.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation Restoration handles structured data only and performs no native filesystem or process operation.
 * @evidence contracts/performance.md#efficient-algorithms Iterative discovery and field linking visit serialized nodes and fields once, with pointer text and property data contributing their actual bytes. The explicit worklist avoids call-stack growth on nested aggregates and cycles.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A source-node map preserves identities within this one received graph; it shares no failure or compiler result across requests.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Maps and worklists belong to this invocation; the caller owns the returned error graph and its shared or circular references. No global error history or native resource is retained.
 */
export declare function restoreCompilerError(value: unknown): Error;
