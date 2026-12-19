import type { ITtscCompilerContext } from "../../structures/ITtscCompilerContext";
import type { StartedResidentTransform } from "./StartedResidentTransform";
/**
 * Start a resident `serve` host for the configured project.
 *
 * Mirrors the plugin spawn of `transformProjectInMemory`, but launches the
 * shared host's `serve` subcommand as one long-lived process instead of a
 * per-call `transform` subprocess. The serve protocol lets the host load a
 * project and answer repeated per-file requests within one process. This
 * function returns the client after spawning; it does not wait for successful
 * initial compilation or certify the custom host's internal caching strategy.
 *
 * The project must contain a transform-stage plugin. Linked-only projects use
 * the generated `cmd/utility-host`, which implements `serve`; a selected custom
 * executable transform owner must implement that same protocol. Check-stage
 * plugins are not run by this resident lane.
 *
 * The returned process transfers to the caller, which must dispose it. Startup
 * fixes the project and plugins; replacing that configuration requires a new
 * host rather than reusing a process built for the previous selection.
 *
 * @param context Project/plugin selection, environment and executable anchors.
 * @returns A resident client and the project root passed to its native host.
 * @throws On synchronous setup failures or an unsupported plugin population.
 *   Asynchronous spawn, compilation and transport failures reach the client.
 * @evidence contracts/common.md#principled-implementation The configured transform population selects one compatible compiler owner, and its serve protocol owns project-relative replies; linked libraries execute within that owner's Program, while custom executable owners must supply the same protocol.
 * @evidence contracts/common.md#clear-and-simple-design Startup resolves project, plugin ownership, compiler and environment before acquiring the child, then returns the process together with its project anchor.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing transforms and conflicting executable owners are setup errors; the selected host is not guessed from a plugin name or rescued through a different compiler after an incompatible selection.
 * @evidence contracts/common.md#meaningful-documentation Separate native paragraphs document startup reuse, host protocol requirements, ignored check plugins and mandatory caller disposal following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native path resolution anchors cwd and config, environment composition uses native name identity, and process startup passes argv separately without shell quoting.
 * @evidence contracts/performance.md#efficient-algorithms Filtering and plugin projection visit P entries and JSON encoding costs their data bytes. Project reads, loader discovery/source builds, compiler package lookup and Node capability resolution have delegated native costs; environment merge/encoding costs its key/value bytes. One resident child serves later requests without this adapter spawning a new transform per file, but initial readiness and host work remain protocol-owned.
 * @evidence contracts/performance.md#reuse-equivalent-work The returned fixed-project process is shared across requests rather than caching responses in this adapter; the serve producer owns transformed-text state and update semantics. A changed startup selection requires a new host, and custom host correctness is a protocol requirement rather than an observed guarantee here.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Configuration/environment preparation precedes resident child acquisition; the caller receives the cleanup obligation. Client retirement closes pipes, rejects pending calls and attempts signals with a grace timer, but does not await child close or guarantee termination when OS signaling fails. Pending calls, line data and active host duration have no configured ceiling here; delegated preparatory child/artifact lifetimes remain with their owners.
 */
export declare function startResidentTransform(context: ITtscCompilerContext): StartedResidentTransform;
