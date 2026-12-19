import type { PluginContentIdentities } from "./PluginContentIdentities";
/**
 * The compiler target a source build compiles against, chosen from the
 * TypeScript line the project installs.
 *
 * The SDK ships one 7.1 bridge and facade tree. Older versions fail before
 * compilation. A newer line warns once. Unknown versions use the shipped
 * compiler while the launcher handles missing binaries.
 *
 * @evidence contracts/common.md#principled-implementation The target follows the installed compiler's major.minor line, the unit at which the shim API is audited; a prerelease of a line such as 7.1.0-dev belongs to that line. A newer line falls back to the newest audited target rather than to an unaudited commit.
 * @evidence contracts/common.md#clear-and-simple-design One namespace owns line parsing, version reading and the optional batch tag, leaving overlay discovery to SourcePluginWorkspace and builds to buildSourcePlugin.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No project, plugin or fixture name selects a target; only the compiler version does.
 * @evidence contracts/common.md#meaningful-documentation Native prose states the supported lines, the newer-line fallback and the unreadable-version default.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The namespace declaration itself performs no native operation; its members state their own boundaries.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace declaration executes nothing.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The namespace declaration coordinates no work.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The namespace declaration retains nothing.
 */
export declare namespace CompilerTarget {
    /**
     * A supported compiler line: the major.minor of the TypeScript releases one
     * shipped shim tree targets.
     *
     * @evidence contracts/common.md#principled-implementation Each member names a line whose shims this release ships and audits.
     * @evidence contracts/common.md#clear-and-simple-design A closed union lets every switch over targets be checked for completeness.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Members are shipped lines, not installed versions.
     * @evidence contracts/common.md#meaningful-documentation Native prose states what a member names.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation A type performs no native operation.
     * @evidenceExclude contracts/performance.md#efficient-algorithms A type executes nothing.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A type coordinates no work.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources A type retains nothing.
     */
    type Line = "7.1";
    /** The newest supported line, which a newer installed line falls back to. */
    const NEWEST: Line;
    /**
     * The build tag a build compiles with when the compiler source declared in
     * `TTSC_TSGO_SOURCE` contains an `internal/batch` directory; builds without
     * that package carry none, so a file marked `!ttsc_compiler_batch` is the
     * no-op side.
     */
    const COMPILER_BATCH_TAG = "ttsc_compiler_batch";
    /**
     * The line a compiler version belongs to, and whether that version is newer
     * than every supported line. A version without a readable major.minor maps to
     * 7.1.
     *
     * @evidence contracts/common.md#principled-implementation Reads the leading major.minor of a semver-shaped version, so a prerelease such as 7.1.0-dev.20261019.1 maps to its own line; versions before 7.1 fail, and any later line is newer than the newest target.
     * @evidence contracts/common.md#clear-and-simple-design One pure mapping serves both the manifest and the custom-binary version source.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unreadable text maps to the shipped 7.1 target instead of being guessed.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the prerelease, newer-line and unreadable cases.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The mapping reads its argument only.
     * @evidence contracts/performance.md#efficient-algorithms One anchored regular-expression match over the version text.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The pure mapping coordinates no shared work.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The mapping retains nothing.
     */
    function lineOf(version: string): {
        line: Line;
        newer: boolean;
    };
    /**
     * The target for a project: the line of the TypeScript compiler it installs,
     * or of `TTSC_TSGO_BINARY` when that names a custom compiler. A version newer
     * than every target selects the newest and warns once per version on stderr.
     *
     * A ttsx run names the compiler it resolved through `TTSC_TSGO_BINARY`, so
     * every plugin load of its program asked that binary for its version again
     * (samchon/ttsc#1852). With a record store the answer is kept under the
     * binary's content identity (`runtimeExecutableIdentity`) for later
     * processes, as runtime probes are (#1723).
     *
     * @param projectRoot Project whose compiler is resolved.
     * @param env Effective environment of the load.
     * @param identities Optional record store of the project's plugin cache.
     * @param additionalProjectRoots Consumer roots excluded from version scratch.
     * @evidence contracts/common.md#principled-implementation resolveTsgo locates the same compiler the project's build runs; its manifest version is used, and a custom binary is asked for --version since it has no manifest. An unresolvable compiler maps to the 7.1 default, leaving the build's own resolution to report it.
     * @evidence contracts/common.md#clear-and-simple-design Version reading stays here and line mapping in lineOf; callers receive only the line.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The project's real compiler decides the target; no fixture name or path pattern does.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the two version sources and the warning.
     * @evidence contracts/portability.md#os-neutral-implementation resolveTsgo and spawnNative own the native lookup and process launch; the version text is read without shell interpretation.
     * @evidence contracts/performance.md#efficient-algorithms A manifest version costs resolveTsgo's lookup; only a custom binary adds one --version process.
     * @evidence contracts/performance.md#reuse-equivalent-work With a record store, a currently proven executable identity reuses its successful --version answer within and across processes. An unproven identity or failed probe supplies no reusable answer. Installed manifest versions are resolved afresh.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The warned set grows with distinct newer versions for the process lifetime. Version records belong to the disk collector, and synchronous native probes release their process on return.
     */
    function resolve(projectRoot: string, env: NodeJS.ProcessEnv, identities?: PluginContentIdentities.Store, additionalProjectRoots?: readonly string[]): Line;
    /**
     * Add the batch tag only when the declared compiler supplies internal/batch.
     * Merge with the last tags setting from GOFLAGS or the Go environment file.
     *
     * @evidence contracts/common.md#principled-implementation GOFLAGS reaches every go command a build runs, so go list, the package-artifact probe and go build select the same tagged files; an existing -tags list gains the needed tags instead of being replaced, and flags stored by go env -w survive because Go reports them before the variable is set.
     * @evidence contracts/common.md#clear-and-simple-design One environment transform owns the batch build tag instead of threading tags through each Go command.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Other GOFLAGS entries are kept unchanged and in order, the stored value comes from Go itself rather than a handwritten environment-file location, and a build without a batch-hook compiler source returns env unchanged.
     * @evidence contracts/common.md#meaningful-documentation Native prose states when each tag applies, the merge behavior and why the stored value is read.
     * @evidence contracts/portability.md#os-neutral-implementation Go locates and reads its own environment file; resolveGoCompiler, GoToolResolution and GoEnvironmentReading own the native lookup and launch, and node:path/node:fs check whether the declared compiler source contains an internal/batch directory without platform path assumptions.
     * @evidence contracts/performance.md#efficient-algorithms Observes a declared compiler source and scans the GOFLAGS fields once. Tagged builds that inherit stored flags use a qualified Go answer or run up to three probes to establish its SDK and environment file.
     * @evidence contracts/performance.md#reuse-equivalent-work With a record store the stored value is answered across loads while the file `go env -w` writes, the tool and the variables hold; without one it is read afresh.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned environment is a caller-owned copy, and the go env process is synchronous and released on return.
     */
    function buildEnv(env: NodeJS.ProcessEnv, _line: Line, cwd: string, identities?: PluginContentIdentities.Store, additionalProjectRoots?: readonly string[]): NodeJS.ProcessEnv;
    /**
     * GOFLAGS without the injected `ttsc_compiler_batch` tag. Retain a final
     * empty setting when it clears earlier caller tags. Other flags keep their
     * original spellings and order.
     *
     * @evidence contracts/common.md#principled-implementation The batch tag is ttsc's own selection, not the caller's Go environment; the environment digest of a source state omits them so a reader with the caller's environment reproduces the state, while the build key still separates targets and compiler-batch builds through their overlay modules.
     * @evidence contracts/common.md#clear-and-simple-design The inverse of buildEnv's merge lives beside it, so the two cannot disagree on the tags or the -tags syntax.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Only the exact ttsc tags are removed; every other tag and flag is kept.
     * @evidence contracts/common.md#meaningful-documentation Native prose states what is removed and what is kept.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation GOFLAGS is a Go-defined space-separated value; the transform touches no native resource.
     * @evidence contracts/performance.md#efficient-algorithms One pass over the GOFLAGS fields.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The pure transform coordinates no shared work.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The transform retains nothing.
     */
    function withoutTag(flags: string): string;
}
