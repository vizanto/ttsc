interface Observations {
    hostInputs?: readonly string[];
    hostInputHashes?: Readonly<Record<string, string | null>>;
    hostInputRealpaths?: Readonly<Record<string, string | null>>;
}
/**
 * Join two phases' content and path witnesses by declared input. Build reports
 * keep literal keys in encounter order. Transform reports use sorted absolute
 * paths and return the second phase's declarations for reuse.
 *
 * Recheck stages that crossed a native invocation. A fresh stage already
 * carries current observations. A declaration without proof blocks reuse unless
 * discovery explicitly deferred its proof to the following stage.
 *
 * @evidence contracts/common.md#principled-implementation Each declared side needs matching evidence. A missing file has a null witness, distinct from an unavailable witness.
 * @evidence contracts/common.md#clear-and-simple-design Hashes and targets use one declaration set per stage and the same agreement rule.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Undeclared values never repair missing evidence. Only an explicitly deferred first declaration may rely on a later result.
 * @evidence contracts/common.md#meaningful-documentation The comment identifies the stage boundary and the exception for deferred plugin inputs.
 * @evidence contracts/portability.md#os-neutral-implementation Build keys are opaque. Native resolution keys transform declarations. The observation phase owns filesystem and realpath semantics.
 * @evidence contracts/performance.md#efficient-algorithms Index each input list once and visit the union once for both witnesses. Only transforms sort the union. Rechecking adds filesystem lookups and the bytes of the files hashed.
 * @evidence contracts/performance.md#reuse-equivalent-work One invocation-local phase serves both stages and both witness kinds. Each path enters the join once.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Sets and evidence maps scale with declared inputs. The phase and its filesystem observations expire on return.
 */
export declare function mergeHostInputs(first: Observations | undefined, second: Observations, mode: "build" | "neither" | "first" | "both", deferred?: readonly string[]): {
    hostInputs: string[];
    hostInputHashes: Record<string, string | null>;
    hostInputRealpaths: Record<string, string | null>;
    secondDeclared: Set<string>;
};
export {};
