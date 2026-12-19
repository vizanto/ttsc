/**
 * Select and prepare a local publisher package cache for an actual cold Go
 * build.
 *
 * The release package may pin an authenticated manifest digest. Explicit local
 * experiments may instead supply both a manifest path and its separately
 * trusted digest. Every candidate must match the selected stock-Go tuple, and
 * the Go client still decides hits from its complete ActionIDs. Preparation is
 * optional; a launched helper failure remains a terminal Go build failure.
 *
 * @evidence contracts/common.md#principled-implementation The selected release or explicit operator digest authenticates manifest bytes, a stock-Go tuple probe limits coverage to effective CGO=0, and Go's GOCACHEPROG retains final action authority.
 * @evidence contracts/common.md#clear-and-simple-design One cold-build selector owns opt-in, trust, tuple, preparation and program quoting, returning an environment copy only after complete admission.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts An absent pack, user cache program, unsupported Go tuple or failed preparation selects ordinary Go before launch; an active helper error is never replayed as an apparent cache miss.
 * @evidence contracts/common.md#meaningful-documentation The comment distinguishes optional preparation from terminal active-helper failure and explains both trust sources.
 * @evidence contracts/portability.md#os-neutral-implementation Native path and platform package resolution choose the host helper; Go's quoted argument grammar is applied without shell expansion on Windows or POSIX.
 * @evidence contracts/performance.md#efficient-algorithms Only cold builds read at most 16 MiB of manifest bytes, hash the bounded value, probe the Go tool once, and request at most eight bounded packs; exact executable hits never call this selector.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Shared local pack admission is performed by the helper; this selector retains no memo that could outlive a changed effective environment.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The existing native task owns the bounded helper subprocess and guards its artifact root; the helper owns downloaded staging, while this call retains only bounded JSON and output buffers.
 */
export declare namespace SourcePackageArtifacts {
    /**
     * Record a cold build's real materialized Go package population for sealing.
     * The operator owns the explicit output root and the records retain local
     * paths until a release publisher consumes and removes them.
     *
     * @evidence contracts/common.md#principled-implementation Only an explicit absolute publisher root and an unused local cache program admit recording; Go list and the subsequent build inspect the same materialized workspace and effective environment.
     * @evidence contracts/common.md#clear-and-simple-design One record directory holds Go package receipts, the action graph and its private overlay, while ordinary builds receive null.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Go computes and records its own actions; this step never hashes package names into cache identities or replaces an existing caller program.
     * @evidence contracts/common.md#meaningful-documentation The comment names the explicit authority, sensitive local receipts and who cleans them after publication.
     * @evidence contracts/portability.md#os-neutral-implementation Native path construction and the shared Go command owner handle host quoting, working directories and native process completion.
     * @evidence contracts/performance.md#efficient-algorithms Only explicit publisher builds collect at most 256 MiB of Go package receipts before the actual build; ordinary and exact-executable paths do not run this mode.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Publisher output is exclusive for one cold attempt and cannot be reused as evidence for a different materialized workspace.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The native scope guards the record directory, a byte cap bounds the saved Go output, and the operator owns its eventual deletion after sealing.
     */
    function record(opts: {
        cwd: string;
        entry: string;
        env: NodeJS.ProcessEnv;
        goBinary: string;
        key: string;
        pluginName: string;
        projectRoot?: string;
        ttscVersion: string;
    }): {
        env: NodeJS.ProcessEnv;
        actionGraph: string;
        sealArgs: string[];
        helper: string;
        outputDir: string;
    } | null;
    /**
     * Seal a successful publisher build before its materialized Go sources
     * retire. The explicit record owner keeps the resulting immutable pack and
     * digest.
     *
     * @evidence contracts/common.md#principled-implementation Sealing runs while the exact source workspace and Go receipts still exist, so source diagnostics come from the successful build rather than a reconstructed approximation.
     * @evidence contracts/common.md#clear-and-simple-design The recorded plan owns one helper invocation and one bounded release receipt.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Publisher failure is terminal for this explicit recording attempt; it cannot publish an unsealed executable while claiming artifact evidence.
     * @evidence contracts/common.md#meaningful-documentation The comment states the materialized-source lifetime requirement and output owner.
     * @evidence contracts/portability.md#os-neutral-implementation The prebuilt native helper receives separate arguments through the owned synchronous process seam.
     * @evidence contracts/performance.md#efficient-algorithms Sealing runs only after an explicitly recorded cold build and streams package bodies through the native helper.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work One successful build supplies one source/action population; its release receipt is not reused for another build.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The native task keeps source and record roots guarded until the helper exits; output retention transfers to the explicit publisher directory.
     */
    function seal(recording: {
        helper: string;
        sealArgs: string[];
        env: NodeJS.ProcessEnv;
        outputDir: string;
    }): void;
    /**
     * A cold source-build backend decision and its bounded transfer receipt.
     *
     * @evidence contracts/common.md#principled-implementation The environment is returned only after the selected helper has admitted its pack population; reason distinguishes ordinary fallback from local preparation.
     * @evidence contracts/common.md#clear-and-simple-design One value carries the invocation environment, decision and optional receipt without changing a cached binary's identity.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A receipt reports preparation, not Go package hits; actual ActionID matching remains with the Go client.
     * @evidence contracts/common.md#meaningful-documentation The comment separates transfer evidence from cache-hit claims.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Paths and environment names are interpreted by the selector, not this value.
     * @evidenceExclude contracts/performance.md#efficient-algorithms This shape chooses no algorithm.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The value itself coordinates no reuse.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The selector and native owner retain resources; the value owns no handle.
     */
    interface Selection {
        env: NodeJS.ProcessEnv;
        reason: string;
        artifactRoot?: string;
        usageReceiptPath?: string;
        receipt?: {
            selectedPacks: string[];
            downloadedPacks: number;
            requests: number;
            compressedBytes: number;
            decodedBytes: number;
            downloadMillis: number;
            extractMillis: number;
            admissionMillis: number;
            totalMillis: number;
            storage: {
                baseBytes: number;
                overlayBytes: number;
                stagingBytes: number;
                pinnedBytes: number;
                baseFiles: number;
                overlayFiles: number;
                stagingFiles: number;
            };
        };
    }
    /**
     * Return the prepared helper environment, or the unchanged environment and a
     * bounded reason when the optional backend cannot be selected.
     *
     * @evidence contracts/common.md#principled-implementation Explicit opt-in, caller cache authority, release digest, matching Go tuple and fully admitted packs precede a GOCACHEPROG assignment.
     * @evidence contracts/common.md#clear-and-simple-design Every refusal returns the same environment and one reason; successful preparation returns a copied environment and receipt.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A manifest supplied by an untrusted path cannot self-authenticate, and a failed preflight never starts Go under an unprepared helper.
     * @evidence contracts/common.md#meaningful-documentation The return contract identifies the ordinary path and the success path without implying package hits.
     * @evidence contracts/portability.md#os-neutral-implementation Node path resolution and environment-name identity work across platforms; Go's own quoted command arguments carry spaces without a shell.
     * @evidence contracts/performance.md#efficient-algorithms Only an opted-in cold build reads bounded manifest bytes and runs one tuple plus one preparation process; Go performs any later per-action lookup locally.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work No positive tuple or preparation result is memoized across source-build invocations.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The task's native retirement guard covers the shared artifact root before the helper runs; the child owner settles each synchronous process and the Go helper owns its staging cleanup.
     */
    function prepare(opts: {
        artifactRoot: string;
        cwd: string;
        entry: string;
        env: NodeJS.ProcessEnv;
        goBinary: string;
        pluginName: string;
        quiet?: boolean;
        ttscVersion: string;
    }): Selection;
    /**
     * Report the completed Go client's bounded local action counters. A missing
     * or malformed optional receipt never changes build success.
     *
     * @evidence contracts/common.md#principled-implementation The Go helper alone counts exact get outcomes and publishes its receipt after close; preparation counts are not substituted for package hits.
     * @evidence contracts/common.md#clear-and-simple-design A single post-build read emits bounded hit/miss diagnostics and removes the one-use receipt.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A missing receipt is reported as unavailable, not as zero misses or complete publisher coverage.
     * @evidence contracts/common.md#meaningful-documentation The comment separates optional observation failure from the completed build result.
     * @evidence contracts/portability.md#os-neutral-implementation Native path and file APIs read the helper's one-use receipt under its selected artifact root.
     * @evidence contracts/performance.md#efficient-algorithms A cold artifact-backed build reads at most one MiB of bounded action IDs once; exact executable hits never enter this path.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each helper process writes a distinct receipt and no prior counters authorize a new build.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Finally removes the owned single receipt after reading or refusal, while the helper and native scope own body pins.
     */
    function reportUsage(selection: Selection, pluginName: string, quiet: boolean): void;
}
