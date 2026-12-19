import { PluginBuildEnvironmentWitness } from "./PluginBuildEnvironmentWitness";
import type { PluginContentIdentities } from "./PluginContentIdentities";
/**
 * Acquire current Go values together with their environment-file evidence.
 * Build digests and syntax readers share this owner; a file-location hint is
 * never a retained positive environment verdict (#1516, #1712).
 *
 * @evidence contracts/common.md#principled-implementation The acquisition pairs actual Go output with native pre-read file evidence; callers retain their own completeness and reuse policy.
 * @evidence contracts/common.md#clear-and-simple-design One namespace owns environment-file discovery and native acquisition for build and manifest clients.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No handwritten default GOENV path or process-permanent environment success replaces native Go.
 * @evidence contracts/common.md#meaningful-documentation Prose distinguishes observation from a discovery hint and identifies both consumers.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The read member owns native observation and execution.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The read member owns acquisition and identity costs.
 * @evidence contracts/performance.md#reuse-equivalent-work `read` shares only file-location hints and always runs Go; `recorded` shares a whole answer across processes only under its variables and witness.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The read member describes the private hint map and delegated native lifetime.
 */
export declare namespace GoEnvironmentReading {
    /**
     * Lend native Go observations to the current synchronous watch-load step.
     *
     * @evidence contracts/common.md#principled-implementation The active load can retain observations even when Go returns no settings or the later package selection fails.
     * @evidence contracts/common.md#clear-and-simple-design The native settings reader owns observation, and the load owns recovery publication.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Restores the prior observer before a generator may suspend, so unrelated requests cannot borrow its watch inputs.
     * @evidence contracts/common.md#meaningful-documentation Describes the synchronous ownership boundary.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The scope itself performs no native operation.
     * @evidence contracts/performance.md#efficient-algorithms Installs and restores one callback for the duration of one step.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The scope grants no reuse authority.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Callback ownership is restored in finally. The load owns any transferred observations.
     */
    function withRecoveryObservations<T>(observe: ((witness: PluginBuildEnvironmentWitness.Record) => void) | undefined, step: () => T): T;
    /**
     * Project temporary workspace observations before they reach the watcher.
     *
     * @evidence contracts/common.md#principled-implementation Forwards native observations through the caller's workspace projection while that workspace exists.
     * @evidence contracts/common.md#clear-and-simple-design The existing scoped observer owns installation and restoration.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The projection does not create recovery authority when no observer is active.
     * @evidence contracts/common.md#meaningful-documentation Identifies where projection occurs and who receives it.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The caller supplies the native projection.
     * @evidence contracts/performance.md#efficient-algorithms Installs a single callback only when an observer exists.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This scope retains no result.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The existing scope restores the callback in finally.
     */
    function withRecoveryProjection<T>(project: (witness: PluginBuildEnvironmentWitness.Record) => PluginBuildEnvironmentWitness.Record, step: () => T): T;
    /**
     * Transfer actual native selection inputs to an active recovery observer.
     *
     * @evidence contracts/common.md#principled-implementation Only native witness keys are retained and selectors in the command's working directory remain with its source or scratch owner.
     * @evidence contracts/common.md#clear-and-simple-design Both settings and package selection use the same projection into the active load.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Captured signatures are forwarded without substituting later native observations.
     * @evidence contracts/common.md#meaningful-documentation Identifies the transfer and its owner.
     * @evidence contracts/portability.md#os-neutral-implementation Native workspace selectors use Node path joining, and original witness keys retain byte spellings.
     * @evidence contracts/performance.md#efficient-algorithms The active observer needs one pass over supplied keys and a map of the external observations.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Transferring proof does not validate it.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The receiving load owns the transferred map.
     */
    function reportRecovery(witness: PluginBuildEnvironmentWitness.Record | undefined, cwd: string): void;
    /**
     * Whether Go's user settings location can depend on child cwd.
     *
     * @evidence contracts/common.md#principled-implementation The explicit setting takes precedence, and the host's native user-config variable can make the default relative.
     * @evidence contracts/common.md#clear-and-simple-design Package, workspace and manifest readers share the same precondition.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The test does not guess the default Go settings file.
     * @evidence contracts/common.md#meaningful-documentation Identifies the settings location's working-directory dependency.
     * @evidence contracts/portability.md#os-neutral-implementation The shared environment accessor and native path rules establish the setting and relativity.
     * @evidence contracts/performance.md#efficient-algorithms A fixed number of variable lookups and path classification require no native probe.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work No result is retained.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources No resource is acquired.
     */
    function hasRelativeFile(env: NodeJS.ProcessEnv): boolean;
    /**
     * Acquire a recovery-only settings path before a workspace command starts.
     *
     * @evidence contracts/common.md#principled-implementation An explicit name or the actual local Go launcher's default is resolved from the impending command's native cwd and stated before that command starts.
     * @evidence contracts/common.md#clear-and-simple-design Reuses default discovery and witness projection from the settings reader and workspace owner.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Discovery does not replace the command's settings or confer reusable authority.
     * @evidence contracts/common.md#meaningful-documentation Identifies when the path is acquired and where its evidence is sent.
     * @evidence contracts/portability.md#os-neutral-implementation Go supplies the default location and the shared native cwd helper resolves its spelling.
     * @evidence contracts/performance.md#efficient-algorithms Only an active recovery observer and a cwd-sensitive default can add a native subprocess before workspace preparation.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Reports current native metadata only.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Owns a temporary map and delegates native capture cleanup.
     */
    function reportWorkspaceSettings(goBinary: string, cwd: string, env: NodeJS.ProcessEnv, projectRoot: string | undefined, additionalProjectRoots: readonly string[] | undefined, project: (witness: PluginBuildEnvironmentWitness.Record) => PluginBuildEnvironmentWitness.Record): void;
    /**
     * Run `go env -json` for the requested keys and `GOENV`, the file `go env -w`
     * writes, witnessing that file before the run reads it.
     *
     * The file decides the reading without being part of it, so only its metadata
     * is kept, and it must be taken before the read: metadata taken after would
     * describe an edit that landed between the two, and a reading of the old
     * content would pass as proven. Which file `go env` reads is known only from
     * its answer, so the file this Go tool and environment named last is
     * witnessed first, and a reading that names another is taken again with that
     * one witnessed. A file that keeps moving between runs leaves the reading
     * unwitnessable, so a kept reading or a build keyed on it never holds.
     *
     * The location hint also comes from the record store when one is supplied, so
     * a new process witnesses the right file on its first run instead of running
     * `go env` once only to learn the name.
     *
     * @param identities Optional record store carrying the hint across processes.
     * @param projectRoot Consumer boundary for child output and scratch.
     * @param additionalProjectRoots Other consumer roots excluded from scratch.
     * @returns Go's values and whether the launcher supplied them, or `undefined`
     *   when native acquisition or JSON decoding failed.
     * @evidence contracts/common.md#principled-implementation Actual Go supplies values and the environment-file path; pre-read metadata and bounded rediscovery preserve the earliest file witness instead of attaching a later state to an earlier read.
     * @evidence contracts/common.md#clear-and-simple-design One acquisition serves build hashing and manifest syntax qualification; callers choose keys and own interpretation and cache admission.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A remembered file name is only a discovery hint. Every call executes Go, and unresolved movement marks its witness unproven rather than lending a historical positive verdict.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain why file discovery can repeat and distinguish unavailable acquisition from current authority.
     * @evidence contracts/portability.md#os-neutral-implementation Go reports its actual environment-file location; native path metadata and the existing Go process owner supply observation and execution semantics.
     * @evidence contracts/performance.md#efficient-algorithms Hashing the complete tool/environment identity and up to three JSON settings queries process full name/value/output bytes. A POSIX root containing the replacement character can add one plain byte confirmation to each settings query. A cold same-root answer can also query the launcher's local version once. File discovery uses metadata without an SDK walk.
     * @evidence contracts/performance.md#reuse-equivalent-work Each call queries current Go settings. File-location hints are shared in process and through the record store. A same-root launcher version is reused in process only for the same executable, environment and working directory while their metadata evidence holds.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The module retains one file-location hint per tool and environment and one current version proof per launcher path without eviction. The answer store collects persisted hints. Command capture belongs to spawnGoTool and the caller owns the settings witness.
     */
    function read(goBinary: string, cwd: string, env: NodeJS.ProcessEnv, keys: readonly string[], witness: PluginBuildEnvironmentWitness.Record | undefined, identities?: PluginContentIdentities.Store, projectRoot?: string, additionalProjectRoots?: readonly string[]): {
        values: Record<string, unknown>;
        local: boolean;
    } | undefined;
    /**
     * {@link read}, answered from the record a previous process left while
     * everything that reading depended on still holds (`WitnessedLoadAnswers`).
     *
     * A go.mod reader qualifies its parse cache by the Go tool's `GOROOT` and
     * `GOENV` once per load, so every launch ran `go env` for values nothing had
     * changed (samchon/ttsc#1852). The answer depends on the variables the tool
     * receives (`goToolVariables`) and on files no variable names, each witnessed
     * here: the tool, the file `go env -w` writes ({@link read}), the `go.mod` and
     * `go.work` that `cwd` and its ancestors hold or lack, which can switch the
     * toolchain, and the toolchain's own `go.env`, observed once Go has named its
     * GOROOT.
     *
     * @param goBinary The Go tool.
     * @param cwd Working directory of the run.
     * @param env Effective environment of the run.
     * @param keys Requested `go env` keys.
     * @param witness Receives the paths the answer depends on.
     * @param identities Optional record store; without it every call runs Go.
     * @param projectRoot Consumer boundary for child output and scratch.
     * @returns The parsed object, or `undefined` when Go could not answer.
     * @evidence contracts/common.md#principled-implementation A recorded answer is served only under every variable the tool receives and the metadata of every file that selects its toolchain or environment; Go answers whenever either moved.
     * @evidence contracts/common.md#clear-and-simple-design The shared witnessed-answer owner carries the proof; this member only names what Go reads.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts No handwritten Go value or path is assumed: the values and the environment-file location still come from Go.
     * @evidence contracts/common.md#meaningful-documentation Native prose lists each witnessed dependency and why it can change the answer.
     * @evidence contracts/portability.md#os-neutral-implementation The key preserves Go's original cwd spelling and the caller's base for a relative cwd. Native directory identity qualifies the selected ancestry, and Go reports its own GOROOT and GOENV.
     * @evidence contracts/performance.md#efficient-algorithms A hit hashes the variables and observes the physical and possible PWD ancestry, SDK and delegated PATH evidence recorded at the miss. A miss runs up to three JSON settings queries, each with a plain POSIX byte confirmation if the reported root contains the replacement character. It can also add one cold launcher-version query when the root matches the launcher.
     * @evidence contracts/performance.md#reuse-equivalent-work Equal tool, directory, keys and variables share one Go run across processes while the witness holds.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Records belong to the answer store's collector; nothing is retained in memory.
     */
    function recorded(goBinary: string, cwd: string, env: NodeJS.ProcessEnv, keys: readonly string[], witness: PluginBuildEnvironmentWitness.Record | undefined, identities: PluginContentIdentities.Store | undefined, projectRoot?: string, additionalProjectRoots?: readonly string[]): Record<string, unknown> | undefined;
    /**
     * Observe the launcher and Go's toolchain selection inputs before probing. An
     * ancestor file can start selecting a toolchain when it is created, so the
     * observation includes absent go.mod and go.work files.
     *
     * @evidence contracts/common.md#principled-implementation Capture the launcher, ancestors and initial SDK defaults before Go reads them. On POSIX the physical cwd and any PWD accepted by native device and inode identity supply the starting directories. On Windows Go uses the OS working-directory spelling.
     * @evidence contracts/common.md#clear-and-simple-design Both Go answer families reuse the same pre-probe observations and retain their own reported values.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Native ancestor and SDK paths provide the selection evidence, including absent files. The probe still supplies all Go values.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains when to observe and why missing files matter.
     * @evidence contracts/portability.md#os-neutral-implementation Node native paths find the ancestors and Go's own distribution layout supplies go.env; environment names use SidecarEnvironment's native policy.
     * @evidence contracts/performance.md#efficient-algorithms Two witness lookups per ancestor plus a fixed set for the launcher and inferred SDK. Directory/path length and native stat costs contribute to the traversal.
     * @evidence contracts/performance.md#reuse-equivalent-work The first observation of a path stays in the caller's witness. The two answer families reuse the mechanics of capturing it, with their own freshness checks.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Only the caller's witness retains these observations.
     */
    function witnessToolchain(goBinary: string, cwd: string, env: NodeJS.ProcessEnv, witness: PluginBuildEnvironmentWitness.Record | undefined): void;
}
