"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeCapabilityResolution = writeCapabilityResolution;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const SidecarEnvironment_1 = require("../../compiler/internal/sharedHost/SidecarEnvironment");
const E2ETrace_1 = require("../../internal/E2ETrace");
const CapabilityResolutionFormat_1 = require("./CapabilityResolutionFormat");
const PluginContentIdentities_1 = require("./source/PluginContentIdentities");
const SourceBuildCacheLayout_1 = require("./source/SourceBuildCacheLayout");
const pluginSourceFilesSignature_1 = require("./source/pluginSourceFilesSignature");
const pluginSourceState_1 = require("./source/pluginSourceState");
/**
 * Record the answer and the state it was true for.
 *
 * The state is the one the plugin load read, not the one found now: each input
 * is recorded with the evaluation-time hash and physical path the load proved
 * (`hostInputHashes`, `hostInputRealpaths`). A later read proves the entry by
 * comparing those with the filesystem, so hashing the inputs again here would
 * pair an answer computed from one state with another state, and an input that
 * moved while the descriptors evaluated would bless the stale answer for as
 * long as it held still afterwards. An answer with an input the load could not
 * prove is not recorded at all: nothing could prove it later either, and the
 * next resolution walks again.
 *
 * A write failure is not reported. The cache is an optimization over a walk
 * that still works, and a read-only or full disk is a reason to be slower, not
 * a reason to replace a successfully discovered answer. The owning resolver
 * catches failures in its load/publication block; this does not establish a
 * never-throws contract for its earlier authority/tool lookup stages.
 *
 * Returns the published entry, or null when no complete entry was written.
 * Publication is not a freshness assertion: the reader must still prove its
 * recorded observations before dependent results can reuse it. Private opt-in
 * tracing records the reached refusal branch or successful rename. It neither
 * retries persistence nor observes an unexecuted proof comparison; failures
 * inside the trace writer cannot replace this result.
 *
 * Default workspace storage is marked before even the clock probe is written,
 * so a first answer cannot make a later root search choose a different
 * installation under the root ownership policy. The probe and answer use the
 * marker's returned physical spelling, not a retained directory handle;
 * publication assumes that path remains stable. An explicit `TTSC_CACHE_DIR`
 * remains caller-owned.
 *
 * @evidence contracts/common.md#principled-implementation Retained inputs carry load-time hash/realpath and expected authority; default root provenance is marked before clock-probe or answer publication, while source digest acceleration must reconstruct the recorded build state.
 * @evidence contracts/common.md#clear-and-simple-design The writer persists a narrow copied answer and proof entry; descriptor discovery and binary building remain outside persistence.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Host proofs are not rehashed now to bless an answer computed earlier; unavailable proof prevents a write, and write failure does not invent a capability answer.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain evaluation-time proof, best-effort persistence and first-write default-root selection, with member/tag separation following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native path.resolve/join, the shared physical-root marker and same-directory rename preserve OS-neutral identities; source witnesses use actual device metadata.
 * @evidence contracts/performance.md#efficient-algorithms Normalized path Set deduplication and text-sensitive sorting precede own-key proof copies. Source digest acceleration can enumerate/query signatures twice, read full source bytes and observe build environment; authority/root/probe/publication operations also cost native work. Plugin capability maps, full manifest/context/proof/source text and complete JSON serialization contribute storage and processing beyond plugin count.
 * @evidence contracts/performance.md#reuse-equivalent-work Persistence stores one complete project answer under the shared format key; later reuse must reprove these exact evaluation/build states rather than treating writing as validation.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Same-directory staging cleanup is attempted in finally and can fail; serialized/copied entry data scales with the full answer and transfers to the caller/storage owner. Default entry pruning has interval/protection/failure limits and caller-selected roots remain caller-owned; transient probe removal is likewise an owning helper's attempt, with no guaranteed deletion or independent byte ceiling here.
 */
function writeCapabilityResolution(options, answer) {
    let file = CapabilityResolutionFormat_1.CapabilityResolutionFormat.resolutionFile(options);
    if (file === null) {
        E2ETrace_1.E2ETrace.capabilityResolution("write-refused", {
            reason: "storage-authority-unavailable",
        });
        return null;
    }
    if (options.expectedAuthority !== undefined &&
        options.expectedAuthority !== file) {
        E2ETrace_1.E2ETrace.capabilityResolution("write-refused", {
            file,
            reason: "authority-changed",
        });
        return null;
    }
    const hostInputs = [
        ...new Set(answer.hostInputs
            .filter((input) => input !== "")
            .map((input) => node_path_1.default.resolve(input))),
    ].sort();
    if (hostInputs.length === 0) {
        E2ETrace_1.E2ETrace.capabilityResolution("write-refused", {
            file,
            reason: "empty-host-inputs",
        });
        return null;
    }
    const hostInputHashes = {};
    const hostInputRealpaths = {};
    for (const input of hostInputs) {
        const hashPresent = Object.prototype.hasOwnProperty.call(answer.hostInputHashes, input);
        let realpathPresent;
        if (!hashPresent ||
            !(realpathPresent = Object.prototype.hasOwnProperty.call(answer.hostInputRealpaths, input))) {
            E2ETrace_1.E2ETrace.capabilityResolution("write-refused", {
                file,
                input,
                reason: "host-proof-missing",
                hashPresent,
                realpathPresent,
            });
            return null;
        }
        hostInputHashes[input] = answer.hostInputHashes[input];
        hostInputRealpaths[input] = answer.hostInputRealpaths[input];
    }
    if (!SidecarEnvironment_1.SidecarEnvironment.read(options.env ?? process.env, "TTSC_CACHE_DIR")) {
        try {
            const physicalRoot = SourceBuildCacheLayout_1.SourceBuildCacheLayout.markDefaultWorkspaceCacheRoot(node_path_1.default.dirname(node_path_1.default.dirname(file)));
            file = node_path_1.default.join(physicalRoot, SourceBuildCacheLayout_1.SourceBuildCacheLayout.CAPABILITY_CACHE_DIRNAME, node_path_1.default.basename(file));
        }
        catch {
            E2ETrace_1.E2ETrace.capabilityResolution("write-refused", {
                file,
                reason: "default-root-unavailable",
            });
            return null;
        }
    }
    const evidence = PluginContentIdentities_1.PluginContentIdentities.sourceEvidence(PluginContentIdentities_1.PluginContentIdentities.mintReference(node_path_1.default.dirname(file)));
    const discoveryManifestProjections = Object.fromEntries(Object.entries(answer.discoveryManifestProjections ?? {}).filter(([input]) => typeof hostInputHashes[input] === "string"));
    const entry = {
        ...(Object.keys(discoveryManifestProjections).length === 0
            ? {}
            : { discoveryManifestProjections }),
        hostInputHashes,
        hostInputRealpaths,
        hostInputs,
        manifest: answer.manifest,
        pluginSources: Object.fromEntries(Object.entries(answer.pluginSources).map(([directory, state]) => [
            directory,
            recordPluginSource(directory, state, evidence, node_path_1.default.resolve(options.cwd), options.identities),
        ])),
        plugins: answer.plugins.map((plugin) => ({
            binary: plugin.binary,
            capabilities: { ...plugin.capabilities },
        })),
        projectContext: answer.projectContext,
        version: CapabilityResolutionFormat_1.CapabilityResolutionFormat.formatVersion(options.version),
    };
    const staging = `${file}.${String(process.pid)}.${node_crypto_1.default.randomUUID()}.tmp`;
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
        // Written beside the target and renamed, so a reader never sees half an
        // entry: a truncated JSON parses as a failure and falls back, but a
        // partially written one could parse and be believed.
        node_fs_1.default.writeFileSync(staging, JSON.stringify(entry), "utf8");
        node_fs_1.default.renameSync(staging, file);
        E2ETrace_1.E2ETrace.capabilityResolution("write-published", {
            file,
            hostInputs: hostInputs.length,
        });
        return entry;
    }
    catch {
        E2ETrace_1.E2ETrace.capabilityResolution("write-refused", {
            file,
            reason: "publication-exception",
        });
        return null;
    }
    finally {
        try {
            node_fs_1.default.rmSync(staging, { force: true });
        }
        catch {
            // Cache cleanup must not replace the uncached discovery result.
        }
    }
}
/**
 * A plugin source as the entry records it: its state, with the digest of its
 * files and the metadata signature they were read under when a read can vouch
 * for both (`ITtscCapabilityPluginSource`).
 *
 * The digest is read here, between two signatures, because the load's own
 * reading is not one this writer can place in time: the digest is kept only
 * when both signatures agree, every stamp was separable from a reference minted
 * before the read, and the digest gives the very state the load reported, so
 * the entry never vouches for sources the binary was not built from. Anything
 * else records the state alone, which a read proves in full. The digest comes
 * from the project's record store when its metadata still holds there, which
 * places it inside the same two signatures, so a new process does not read
 * every source byte again (#1725).
 */
function recordPluginSource(directory, state, evidence, projectRoot, identities) {
    try {
        const before = (0, pluginSourceFilesSignature_1.pluginSourceFilesSignature)(directory, evidence);
        const digest = PluginContentIdentities_1.PluginContentIdentities.sourceDirectory(identities, directory);
        const after = (0, pluginSourceFilesSignature_1.pluginSourceFilesSignature)(directory, evidence);
        if (before !== undefined &&
            after !== undefined &&
            before.signature === after.signature &&
            after.separable &&
            (0, pluginSourceState_1.pluginSourceState)(directory, { projectRoot, sourceDigest: digest }) ===
                state) {
            return { digest, signature: after.signature, state };
        }
    }
    catch {
        // A source that cannot be read now is proven in full when the entry is.
    }
    return { state };
}
//# sourceMappingURL=writeCapabilityResolution.js.map