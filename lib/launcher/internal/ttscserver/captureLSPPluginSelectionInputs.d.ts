import { PluginBuildEnvironmentWitness } from "../../../plugin/internal/source/PluginBuildEnvironmentWitness";
import type { ILSPPluginSelectionInputs } from "./ILSPPluginSelectionInputs";
/**
 * The inputs a `ttscserver` session's plugin selection was loaded from, which
 * the native host watches for the life of the session, or `undefined` when one
 * of them no longer holds the state the load proved.
 *
 * A session runs the sidecar binaries and the capabilities one plugin load
 * resolved at startup. The load read the descriptors and the files they
 * resolved (`hostInputs`), and it built each binary from the Go sources of its
 * `pluginSources`; a change to any of them selects other plugins, or builds
 * another binary, which only a new session loads. The host ends the session
 * through its reload path when one changes, and the editor starts the next. The
 * shape each travels in is `ILSPPluginSelectionInputs`.
 *
 * What selects the plugins is among them: the project's config chain, whose
 * `compilerOptions.plugins` names them, and the manifests plugin discovery
 * reads. A change there is a selection change, as `ttsc --watch` treats it,
 * rather than only a Program refresh. Left out is a plugin's `configFile` that
 * no descriptor read, which its plugin declares among its own project inputs.
 * The project manifest that discovery alone read changes the selection only
 * when a member discovery reads changes, as a plugin load holds it
 * (`DiscoveryManifestProjection`): this capture accepts it so, and names it
 * with those members for the native host to hold the same way.
 *
 * A regular file with a recorded content proof is read once: its digest and its
 * proof come from the same bytes. Other non-deferred inputs are fingerprinted,
 * then recorded content/target proofs and plugin-source states are checked
 * again. Only paths with a recorded proof participate in that proof comparison.
 * These sequential observations reject detected drift; unavailable markers or
 * changes between reads are not a proof that the complete filesystem stayed
 * fixed throughout capture.
 *
 * @param loaded The plugin load of the session, with the project whose plugin
 *   cache proves its plugin sources from records.
 * @returns The inputs, or `undefined` when the load no longer describes the
 *   filesystem and the selection has to be loaded again.
 * @evidence contracts/common.md#principled-implementation The manifest groups ordinary candidate and source-file digests by directory and carries POSIX byte paths separately. Workspace metadata is projected separately and published only while the original witness holds. Recorded content and physical-target proofs and all plugin-source states are compared again before return; a manifest the load recorded a discovery projection for holds by that projection, the load's own rule, and travels with the discovery member set.
 * @evidence contracts/common.md#clear-and-simple-design Candidate filtering, source enumeration and proof comparison remain separate; the private recorder owns basename insertion into prototype-free maps, including names such as __proto__.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Source omission rules come from the binary builder's shared constants; stale proofs return undefined instead of replacing a loaded selection with guessed current evidence.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain selection versus program refresh, deferred config inputs and the startup race; parameter/result documentation and separated tags follow the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native path operations retain declared spellings, including encoded POSIX physical bytes. Volume roots have no basename and are left out of file-entry maps. Native realpath observations detect retargeting independently of content equality.
 * @evidence contracts/performance.md#efficient-algorithms Path filtering and source walks retain candidate arrays, digest maps and temporary read buffers. Workspace entries pay one metadata projection per key and a separate witness comparison, with no extra SDK content reads. Source-state proof retains its own native and toolchain costs.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This capture validates a particular completed load against current filesystem state; retained plugin/binary reuse belongs to that load's owner, and cached post-load readings would miss drift.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Returned maps transfer to the session builder. Supported readers and source-state helpers own their native acquisition/release boundaries; this mapper stores no cross-call capture or running task, and local output has no independent population or byte ceiling.
 */
export declare function captureLSPPluginSelectionInputs(loaded: {
    deferredHostInputs: readonly string[];
    discoveryManifestProjections?: Readonly<Record<string, string>>;
    hostInputHashes: Readonly<Record<string, string | null>>;
    hostInputRealpaths: Readonly<Record<string, string | null>>;
    hostInputs: readonly string[];
    pluginSources: Readonly<Record<string, string>>;
    workspaceInputs?: ReturnType<typeof PluginBuildEnvironmentWitness.watchInputs>;
    project?: {
        root: string;
    };
}): ILSPPluginSelectionInputs | undefined;
