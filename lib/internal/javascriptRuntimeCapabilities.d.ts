import type { PluginContentIdentities } from "../plugin/internal/source/PluginContentIdentities";
import type { IJavaScriptRuntimeCapabilities } from "./IJavaScriptRuntimeCapabilities";
/**
 * Probe an interpreter instead of inferring its identity from the host.
 *
 * Successful absolute candidates can be reused only while their actual bytes,
 * lexical link and physical target agree. Untrusted preloaded, relative and
 * wrapper candidates are probed anew because those inputs can select mutable
 * behavior. Trusted `--require`/`-r` preloads (`TrustedNodeOptions`) enter the
 * key by the observed `require.cache` `module.children` graph's content
 * digests, startup options and the child lookup context. The child must report
 * the same graph before the probe can publish an answer. The caller vouches for
 * stability during execution and for inputs outside that graph.
 * Cache-ineligible candidates do not acquire executable proofs used only by
 * cache lookup and publication.
 *
 * With a record store, the executable identity is proven from metadata and a
 * probe answer recorded for that identity is reused by a later process (#1723);
 * a recorded answer must still name an executable this runtime is.
 *
 * @param runtime The interpreter to probe.
 * @param env Caller environment merged over this process's.
 * @param cwd Working directory of the probe.
 * @param identities Optional record store of the caller's plugin cache.
 * @param onProof Receives whether the returned answer qualifies for reuse by
 *   the surrounding runtime resolution.
 * @param additionalProjectRoots Consumer roots excluded from probe scratch.
 * @evidence contracts/common.md#principled-implementation A child reports its own feature availability and executable; byte-aware before/after identity and same-executable proof authorize reuse only for a stable absolute runtime with empty NODE_OPTIONS or trusted `--require` preloads keyed by their observed module-graph digests, in process or through an answer recorded under that identity.
 * @evidence contracts/common.md#clear-and-simple-design One probe owner coordinates identity, spawning and parsing; the shared fingerprint helper owns file-content proof and the low-descriptor helper owns the POSIX launch distinction.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Feature availability comes from the actual interpreter rather than its name; descriptor fallback handles a supported kernel constraint and failures produce unsupported capabilities, not fabricated success.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain measured capabilities, reuse restrictions and freshness, with comments separating platform launch and cache permission from tags.
 * @evidence contracts/portability.md#os-neutral-implementation Shared environment merge and lookup apply native name identity to caller precedence and NODE_OPTIONS preload authority, including Windows aliases; Node spawn receives an executable and argv without shell syntax, and only POSIX descriptor exhaustion uses the isolated broker.
 * @evidence contracts/performance.md#efficient-algorithms Environment merge/name handling first decides cache eligibility. Eligible hits prove the executable from a record (three stats and one small read) or read B executable bytes; eligible misses acquire before/after identities around the actual probe. Ineligible calls retain the fresh child without reading executable bytes solely for the forbidden cache. Probe spawning/parsing, a possible descriptor-exhaustion retry and capture-file reads add text/environment/native lookup costs and transient output storage; this adapter sets no explicit byte quota.
 * @evidence contracts/performance.md#reuse-equivalent-work Stable absolute candidates that report their own executable share measured capability results, including false feature flags, within the process and across processes through the record store keyed by the full identity; changed executable bytes, link/target identity, preload options or wrapper identity require another probe, while failed probes without executable identity are not reused.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The synchronous probe owns child completion and fallback captures; finally attempts capture close/removal, whose helper suppresses cleanup failures, so native/file release is unconfirmed on failure. Capability entries retain absolute spellings and path/identity text with no eviction quota; failed identity validation can remove an entry. Returned capability copies transfer to callers.
 */
export declare function javascriptRuntimeCapabilities(runtime: string, env: NodeJS.ProcessEnv, cwd: string, identities?: PluginContentIdentities.Store, onProof?: (proved: boolean) => void, additionalProjectRoots?: readonly string[]): IJavaScriptRuntimeCapabilities;
