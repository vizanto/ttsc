"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.captureLSPPluginSelectionInputs = captureLSPPluginSelectionInputs;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const DiscoveryManifestProjection_1 = require("../../../plugin/internal/load/DiscoveryManifestProjection");
const HostInputObservationPhase_1 = require("../../../plugin/internal/load/HostInputObservationPhase");
const hashHostInputPaths_1 = require("../../../plugin/internal/load/hashHostInputPaths");
const pluginInputAliasEntries_1 = require("../../../plugin/internal/load/pluginInputAliasEntries");
const realpathHostInputPaths_1 = require("../../../plugin/internal/load/realpathHostInputPaths");
const GoSourceInputs_1 = require("../../../plugin/internal/source/GoSourceInputs");
const PluginBuildEnvironmentWitness_1 = require("../../../plugin/internal/source/PluginBuildEnvironmentWitness");
const collectPluginSourceFiles_1 = require("../../../plugin/internal/source/collectPluginSourceFiles");
const pluginSourceStateHolds_1 = require("../../../plugin/internal/source/pluginSourceStateHolds");
const RuntimeFilesystem_1 = require("../runtime/RuntimeFilesystem");
const LSPProjectInputDigest_1 = require("./LSPProjectInputDigest");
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
function captureLSPPluginSelectionInputs(loaded) {
    const excluded = new Set(loaded.deferredHostInputs.map((file) => node_path_1.default.resolve(file)));
    const descriptorInputs = loaded.hostInputs
        .map((file) => node_path_1.default.resolve(file))
        .filter((file) => !excluded.has(file));
    // Native watches need both spellings: directory notifications can be
    // reported at the physical target, and replacing a link changes selection
    // even when the old target still has the same contents.
    const files = new Set(descriptorInputs);
    const aliases = [];
    const targets = new Set();
    const rawDescriptorFiles = {};
    const recordRaw = (file) => {
        rawDescriptorFiles[file.toString("base64")] ??=
            LSPProjectInputDigest_1.LSPProjectInputDigest.lspProjectInputFileDigest(file);
    };
    for (const file of files) {
        const physical = loaded.hostInputRealpaths[file];
        if (physical === undefined || physical === file)
            continue;
        if (physical !== null) {
            const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(physical);
            if (raw !== undefined)
                recordRaw(raw);
            else if (!physical.includes("\0"))
                targets.add(physical);
        }
        aliases.push(file);
    }
    for (const target of targets)
        files.add(target);
    for (const entry of (0, pluginInputAliasEntries_1.pluginInputAliasEntries)(aliases, {
        endpoint: "linked",
        rawEntry: recordRaw,
    }))
        files.add(entry);
    const proven = descriptorInputs.filter((file) => Object.prototype.hasOwnProperty.call(loaded.hostInputHashes, file));
    // A proven regular file is digested from the very bytes its proof below
    // compares, so the native host's baseline is the content the load was proven
    // against rather than another read that a change and its revert could
    // separate from the proof.
    const provenBytes = new Map();
    for (const file of proven)
        try {
            if (!node_fs_1.default.lstatSync(file).isFile())
                continue;
            const bytes = RuntimeFilesystem_1.RuntimeFilesystem.readObservedRegularFile(file, true);
            if (bytes !== undefined)
                provenBytes.set(file, bytes);
        }
        catch {
            // Its proof and digest read it apart, as any other input's do.
        }
    const descriptorFiles = {};
    for (const file of files) {
        const bytes = provenBytes.get(file);
        if (bytes === undefined)
            record(descriptorFiles, file);
        else
            recordDigest(descriptorFiles, file, sha256("file\0", bytes));
    }
    const sourceFiles = {};
    for (const source of Object.keys(loaded.pluginSources)) {
        const resolvedSource = node_path_1.default.resolve(source);
        let isDirectory = false;
        try {
            isDirectory = node_fs_1.default.statSync(resolvedSource).isDirectory();
        }
        catch (error) {
            const code = error.code;
            if (code !== "ENOENT" && code !== "ENOTDIR")
                throw error;
        }
        if (!isDirectory)
            continue;
        for (const file of (0, collectPluginSourceFiles_1.collectPluginSourceFiles)(resolvedSource, (directory) => {
            sourceFiles[directory] ??= Object.create(null);
        }))
            record(sourceFiles, file);
    }
    const observationPhase = HostInputObservationPhase_1.HostInputObservationPhase.create();
    const current = (0, hashHostInputPaths_1.hashHostInputPaths)(proven.filter((file) => !provenBytes.has(file)), observationPhase);
    for (const [file, bytes] of provenBytes)
        current[file] = sha256("", bytes);
    // A manifest discovery alone read holds while what discovery reads does.
    const projections = loaded.discoveryManifestProjections ?? {};
    const discoveryManifests = descriptorInputs.filter((file) => Object.prototype.hasOwnProperty.call(projections, file));
    const projectionHolds = (file) => {
        const bytes = provenBytes.get(file);
        return bytes === undefined
            ? DiscoveryManifestProjection_1.DiscoveryManifestProjection.holds(file, projections[file])
            : DiscoveryManifestProjection_1.DiscoveryManifestProjection.of(bytes) === projections[file];
    };
    if (proven.some((file) => current[file] !== loaded.hostInputHashes[file] &&
        !(typeof current[file] === "string" &&
            Object.prototype.hasOwnProperty.call(projections, file) &&
            projectionHolds(file))))
        return undefined;
    const physicalInputs = descriptorInputs.filter((file) => Object.prototype.hasOwnProperty.call(loaded.hostInputRealpaths, file));
    const currentRealpaths = (0, realpathHostInputPaths_1.realpathHostInputPaths)(physicalInputs, observationPhase);
    if (physicalInputs.some((file) => currentRealpaths[file] !== loaded.hostInputRealpaths[file]))
        return undefined;
    // The load's project names the plugin cache whose records prove the sources
    // and the SDK, so a session start does not read them again (#1725).
    for (const [directory, state] of Object.entries(loaded.pluginSources))
        if (!(0, pluginSourceStateHolds_1.pluginSourceStateHolds)(directory, state, {
            projectRoot: loaded.project?.root,
        }))
            return undefined;
    const workspaceFiles = captureWorkspaceFiles(loaded.workspaceInputs);
    if (workspaceFiles === undefined)
        return undefined;
    return {
        omittedNames: GoSourceInputs_1.GoSourceInputs.OMITTED_SOURCE_FILE_NAMES,
        omittedSuffixes: GoSourceInputs_1.GoSourceInputs.OMITTED_SOURCE_FILE_SUFFIXES,
        prunedDirectoryNames: GoSourceInputs_1.GoSourceInputs.PRUNED_SOURCE_DIRECTORY_NAMES,
        descriptorFiles,
        ...(discoveryManifests.length !== 0 && {
            discoveryManifests,
            discoveryManifestMembers: [...DiscoveryManifestProjection_1.DiscoveryManifestProjection.MEMBERS],
        }),
        ...(Object.keys(rawDescriptorFiles).length !== 0 && { rawDescriptorFiles }),
        ...(workspaceFiles.length !== 0 && { workspaceFiles }),
        sourceFiles,
    };
}
/** Project held workspace metadata onto the native session's polling lane. */
function captureWorkspaceFiles(workspace) {
    const entries = Object.values(workspace ?? {}).flatMap(({ entries }) => entries);
    const snapshots = new Map();
    for (const [key] of entries) {
        if (snapshots.has(key))
            continue;
        const entry = PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.pathOf(key);
        if (entry === undefined)
            continue;
        const { file, kind } = entry;
        const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(file);
        if (raw === undefined && !node_path_1.default.isAbsolute(file))
            continue;
        const native = raw ?? file;
        const snapshot = {
            path: Buffer.from(native).toString("base64"),
            kind,
        };
        try {
            const stat = kind === "link"
                ? node_fs_1.default.lstatSync(native, { bigint: true })
                : node_fs_1.default.statSync(native, { bigint: true });
            if (kind === "directory" && !stat.isDirectory()) {
                snapshots.set(key, snapshot);
                continue;
            }
            if (kind === "link")
                snapshot.target = node_fs_1.default
                    .readlinkSync(native, { encoding: "buffer" })
                    .toString("base64");
            if (kind === "directory") {
                const physical = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(native);
                snapshot.physical = Buffer.from(RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(physical) ?? physical).toString("base64");
            }
            snapshot.mode = Number(stat.mode);
            if (kind !== "directory") {
                snapshot.modified = stat.mtimeNs.toString();
                if (kind !== "link" || process.platform !== "win32")
                    snapshot.size = stat.size.toString();
                snapshot.changed = stat.ctimeNs.toString();
            }
            snapshot.device = stat.dev.toString();
            snapshot.inode = stat.ino.toString();
            if (kind === "directory") {
                snapshot.owner = stat.uid.toString();
                snapshot.group = stat.gid.toString();
            }
        }
        catch {
            // The original witness uses the same unavailable-state rule.
        }
        snapshots.set(key, snapshot);
    }
    if (!PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.holds(entries))
        return undefined;
    return [...snapshots.values()];
}
/** Record `file`'s digest under its directory. */
function record(directories, file) {
    recordDigest(directories, file, LSPProjectInputDigest_1.LSPProjectInputDigest.lspProjectInputFileDigest(file));
}
/**
 * The SHA-256 of `bytes` after `frame`: the host-input hash with no frame, the
 * native host's regular-file digest with `file\0`.
 */
function sha256(frame, bytes) {
    return node_crypto_1.default.createHash("sha256").update(frame).update(bytes).digest("hex");
}
/** Record `digest` for `file` under its directory. */
function recordDigest(directories, file, digest) {
    const name = node_path_1.default.basename(file);
    if (name === "")
        return;
    (directories[node_path_1.default.dirname(file)] ??= Object.create(null))[name] = digest;
}
//# sourceMappingURL=captureLSPPluginSelectionInputs.js.map