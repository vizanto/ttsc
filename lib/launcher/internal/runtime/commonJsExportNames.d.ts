import { parseCommonJsExports } from "../parseCommonJsExports";
/**
 * Static CommonJS names under the served module's source identity.
 *
 * Every re-export resolves through that source's CommonJS require authority,
 * including package conditions. The reader supplies JavaScript text or
 * previously parsed metadata for the target; private output paths never become
 * resolution origins. Targets are not evaluated. Failed resolution adds no
 * names and leaves the eventual native load to report its error, whereas a
 * reader's ownership error propagates. Root default metadata is retained for
 * the facade's native own-property ordering; nested default is not
 * re-exported.
 *
 * @evidence contracts/common.md#principled-implementation Node createRequire resolves each edge from the physical source module using require conditions; the runtime supplies its existing source-rescue resolver on supported hook variants. Owned compiler bytes retain TypeScript elision and lowering. Static parsing discovers possible names, while the original loaded helper and facade own values and property semantics.
 * @evidence contracts/common.md#clear-and-simple-design One traversal serves both JavaScript and TypeScript facades. A call-scoped physical seen set prevents mixed-source cycles and duplicate reads without separate emitted/source resolution policies.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Native package resolution and the runtime's existing relative-source policy decide targets. No package-specific exception, foreign loader replacement or target evaluation supplies names.
 * @evidence contracts/common.md#meaningful-documentation Native prose states source-origin and owned-reader authority, unresolved versus reader failure, static-only discovery and direct versus nested default semantics.
 * @evidence contracts/portability.md#os-neutral-implementation Node native require/path resolution and modulePhysicalPath preserve actual filesystem identity, package maps and platform paths without separator rewriting or OS-based casing assumptions.
 * @evidence contracts/performance.md#efficient-algorithms Each reachable physical target is read at most once per scan. The scanner parses text when the reader has no metadata. Edges incur native resolution and set insertion. Source bytes, metadata, names and a DFS stack scale with the reachable graph; no configured graph/depth cap bounds parser or reader work.
 * @evidence contracts/performance.md#reuse-equivalent-work The traversal shares equivalent physical targets within one scan. Compiler-owned emission reuse belongs to the supplied reader; mutable package resolution and source results are not cached across scans here.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Names and visited identities are call-local; only the returned array escapes. The reader and native resolver own their synchronous resources and compiler lifetimes; this scanner retains no historical graph or native handle.
 */
export declare function commonJsExportNames(source: string, filename: string, readSource: (file: string) => string | ReturnType<typeof parseCommonJsExports> | null, resolve?: (parent: string, specifier: string) => string): string[];
