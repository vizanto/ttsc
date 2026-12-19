import type { ITtscCapabilityResolutionEntry } from "./ITtscCapabilityResolutionEntry";
import { PluginContentIdentities } from "./source/PluginContentIdentities";
/**
 * Read the recorded answer for a project, or `null` when there is none that is
 * still true.
 *
 * Fail-closed by construction: every path that cannot prove the entry — a
 * missing file, a parse failure, a format bump, a moved input, a plugin source
 * or build environment the binary was not keyed on, a binary that is gone —
 * returns `null`, and `null` means "walk the project properly". A cache that
 * guessed here would answer "no plugin declares this capability" for a project
 * that had just configured one, which is a wrong answer indistinguishable from
 * the correct answer for the common case.
 *
 * Proving a plugin source consults the process's environment observation;
 * `pluginSourceStateHolds` refreshes that observation on mismatch. A hit avoids
 * descriptor evaluation/discovery but still checks source/build state. Source
 * bytes can be skipped only when a recorded digest, matching signature and
 * fresh separability evidence are available; unavailable evidence also causes a
 * content read, even without a known metadata change. These sequential checks
 * rely on producer declarations and native metadata semantics. Binary presence
 * is checked with existsSync, not a binary content hash or an
 * executable-lifetime claim.
 *
 * @evidence contracts/common.md#principled-implementation Shape/version, both host-input snapshots, every plugin source's build state and binary presence must all hold before returning the recorded answer; any unproved premise yields null for real project discovery.
 * @evidence contracts/common.md#clear-and-simple-design One reader owns entry acceptance while shared format, source-build proof and input-observation helpers own their distinct identities.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts An old executable's existence alone cannot prove current plugin behavior; malformed, raced or incompatible inputs cause normal discovery rather than guessed negative capability answers.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc explains fail-closed absence and which work a hit avoids versus still proves; private helpers explain metadata and bidirectional comparison premises, following the documentation skill's paragraph/tag separation.
 * @evidence contracts/portability.md#os-neutral-implementation Native fs and shared path/realpath observers preserve input spelling/physical projections and query binary presence. Metadata acceleration requires matching device-clock witnesses without inferring precision or case from an OS name; binary contents are not independently identified here.
 * @evidence contracts/performance.md#efficient-algorithms Full entry read/JSON/shape/map checks, host file hashes and realpaths precede source population/signature walks and binary presence queries. Signature reuse avoids source-content reads only under recorded digest/separation premises; other cases hash content, and mismatched state can refresh build environment. Delegated authority/root/executable observation, probe operations and path/key/numeric/record/file bytes contribute native work and transient storage.
 * @evidence contracts/performance.md#reuse-equivalent-work One project/version entry can answer every capability while its recorded hash/physical/source-build projections pass the sequential checks. Metadata acceleration assumes native write/stamp semantics and producer completeness; unavailable observations refuse reuse, without claiming atomic or complete-world identity.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Parsed entry data transfers to the caller. Usage refresh and transient clock-probe removal are attempted by their owners and can skip/fail; default pruning has its own interval/protection/failure policy, while explicit roots remain caller-owned. This reader imposes no entry/input/output byte ceiling.
 */
export declare function readCapabilityResolution(options: {
    /** Invocation directory included in the shared cache-entry identity. */
    cwd: string;
    /** Selected project config identity, as supplied to capability discovery. */
    tsconfig: string;
    /** Ttsc product version, paired with the cache format revision. */
    version: string;
    /** Environment selecting the cache root; ambient process env when omitted. */
    env?: NodeJS.ProcessEnv;
    /**
     * Record store of the project's plugin cache, which proves the runtime and
     * the plugin sources and SDK from metadata instead of their bytes (#1725).
     */
    identities?: PluginContentIdentities.Store;
    /**
     * Precomputed resolution-file path from
     * `CapabilityResolutionFormat.resolutionFile`, avoiding duplicate authority
     * key computation when the caller already computed it for the same inputs.
     */
    file?: string;
}): ITtscCapabilityResolutionEntry | null;
