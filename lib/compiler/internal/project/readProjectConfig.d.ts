import type { ITtscParsedProjectConfig } from "../../../structures/internal/ITtscParsedProjectConfig";
import type { ITtscProjectLocatorOptions } from "../../../structures/internal/ITtscProjectLocatorOptions";
/**
 * Read and resolve the project config subset used by ttsc.
 *
 * Follows `extends` chains (including arrays) and merges compiler options with
 * later configs taking precedence. Path-typed options (`baseUrl`,
 * `declarationDir`, `outFile`, `rootDir`, `tsBuildInfoFile`) are resolved
 * relative to the config that declares them. `${configDir}` paths are resolved
 * against the final consuming config after the extends chain is merged. The
 * `outDir` is resolved to an absolute path when it is a string; a null reset
 * becomes undefined in the returned shape. A declared plugins array replaces
 * inheritance, including an empty array. Array presets merge left to right,
 * with the last branch carrying a declaration supplying plugin entries and
 * their declaring directories. Non-object plugin entries are filtered here;
 * descriptor validation remains with the plugin loader.
 *
 * Config observations include selected lexical paths and missing candidates
 * that could change selection. Package/import-map `extends` uses Node's
 * resolver, whose complete search authority is not exposed here; such a chain
 * marks `configInputsComplete` false and cannot authorize persistent reuse.
 * Completed ancestors are shared only within this read. Each incoming extends
 * edge still selects and observes its lexical candidates before reuse; config
 * bytes, canonical declaring directories and the final configDir are shared
 * within the invocation. Another read performs fresh discovery and evaluation.
 *
 * @param opts Config selection, invocation directory and optional project root.
 * @returns Resolved options, plugin origins, selected identity and config
 *   inputs.
 * @throws When selection, parsing or inheritance fails, including circular
 *   extends chains. Native read failures propagate from the shared reader.
 * @evidence contracts/common.md#principled-implementation Recursive left-to-right option merging retains each declaring directory and final configDir substitution; selected and missing config candidates are recorded, while module inheritance explicitly lacks complete freshness proof.
 * @evidence contracts/common.md#clear-and-simple-design Identity selection, extends resolution and JSONC parsing stay with their shared owners; one recursive merge returns options, plugin origins and config observations together. Separate active and completed collections distinguish circular dependencies from reusable ancestors.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing candidates are real selection premises, and incomplete Node module topology is marked unproved instead of imitated by a guessed package resolver or cache bypass.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc separates option inheritance, path anchors and observation limitations; native member comments and separated tags follow the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native resolution and realpath preserve distinct lexical and physical config identities; option separators and configDir substitution use the shared host-neutral config rule rather than POSIX concatenation.
 * @evidence contracts/performance.md#efficient-algorithms Each distinct canonical config is read, parsed and merged once; each outgoing extends edge of those configs performs native selection and realpath before completed lookup, so shared diamonds no longer expand by inheritance-path count. Record merging and ordered configPaths copies still scale with accumulated option/path volume and can be quadratic along long chains or wide arrays. Candidate observations use a Set and one final sort; native resolution and path-text processing retain their delegated costs.
 * @evidence contracts/performance.md#reuse-equivalent-work One invocation-owned Map shares completed canonical results after incoming lexical selection observations and active-stack cycle checks. Outgoing resolution always uses the canonical declaring file and all entries share the invocation's final configDir, so aliases do not change the merge context. Observed outgoing premises and incomplete module authority are retained with the shared result. No entry survives the read, and independent loader stability reads remain fresh; this synchronous operation does not claim an atomic filesystem snapshot.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The active Set and completed Map belong to one read and retain at most its distinct reachable configs, with merged records/path lists proportional to each reachable subtree. They become reclaimable on return or failure; finally removes active membership, and no historical cache or live handle survives the invocation.
 */
export declare function readProjectConfig(opts?: ITtscProjectLocatorOptions, overlayTemplateOptions?: Record<string, unknown>): ITtscParsedProjectConfig;
