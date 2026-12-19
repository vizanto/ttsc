"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PluginDescriptorEvaluationCache = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const runtimeBuildEnvironment_1 = require("../../../compiler/internal/build/runtimeBuildEnvironment");
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const TrustedNodeOptions_1 = require("../../../internal/TrustedNodeOptions");
const runtimeExecutableIdentity_1 = require("../../../internal/runtimeExecutableIdentity");
const SourceBuildCacheLayout_1 = require("../source/SourceBuildCacheLayout");
const recordCacheFileUse_1 = require("../source/recordCacheFileUse");
const resolveSourceBuildCachePaths_1 = require("../source/resolveSourceBuildCachePaths");
const HostInputObservationPhase_1 = require("./HostInputObservationPhase");
const declaresHostInputReads_1 = require("./declaresHostInputReads");
const hashHostInputPaths_1 = require("./hashHostInputPaths");
const realpathHostInputPaths_1 = require("./realpathHostInputPaths");
/**
 * The persistent answers of isolated CommonJS descriptor evaluations, each
 * recorded with the state it was computed from.
 *
 * Isolated evaluation loads the descriptor graph in a fresh runtime module
 * cache. Its recorded module/candidate content and physical paths, plus the
 * descriptor's own external-read declarations, supply persistence premises;
 * their presence is not detection of every omitted read or side effect. An
 * answer is kept under everything else the evaluation was given: the
 * descriptor, its factory context, the working directory, the effective
 * environment except ttsc's per-run channels and reporting switches
 * (`runtimeBuildEnvironment.unkeyed`), the runtimes that ran it, and this ttsc
 * build. A hit requires matching current stored content/realpath projections;
 * these sequential observations are not an atomic filesystem snapshot and do
 * not distinguish every cause of an unavailable null value.
 *
 * The files a descriptor reads outside its module graph are its own to declare
 * (`hostInputHashes`), so only the answer of a descriptor supplying that
 * declaration is recorded (`declaresHostInputReads`); a declared fingerprint is
 * compared as content on a later read; a separately observed physical target
 * exists only for recorded evaluation inputs. Missing or contradictory input
 * observations refuse a write. The caller also excludes evaluations whose
 * captured diagnostics file is nonempty, since a hit replays no diagnostics.
 * Startup preloads run before these observations and cannot authorize
 * persistence merely through a stable NODE_OPTIONS string. Only
 * `--require`/`-r` preloads whose exact physical paths are listed in
 * `TTSC_CACHE_TRUSTED_PRELOADS` are accepted. The key includes the graph
 * observed by the caller. Publication requires a matching startup graph in the
 * evaluator, which records the files from its startup and final graphs for
 * `read()` to verify on every hit.
 *
 * @evidence contracts/common.md#principled-implementation Persistent evaluation identity includes evaluator format, descriptor/context, working directory, effective environment, actual primary/secondary executable content identities, any trusted `--require` startup preload key part and ttsc version, while the evaluator child records the observed preload module graph into the entry's input proofs verified by `read()`. Acceptance checks recorded input observations and producer-declared external content, not every possible read; untrusted preloads, `--import` and other `NODE_OPTIONS` flags refuse persistence.
 * @evidence contracts/common.md#clear-and-simple-design Locate/read/write separate key construction, proof validation and publication while the loader owns evaluation and its diagnostics.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A descriptor without its explicit external-read declaration is not persisted, and the caller excludes nonempty captured diagnostics because a cache hit cannot replay them.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc explains isolation cost, input-proof responsibility, working-directory/environment identity and write refusal in distinct paragraphs; exported operation comments and tag spacing follow the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native executable identity and same-directory publication handle OS-neutral paths; sorted environment data and actual content/lexical/physical observations detect replacement without OS-name guesses.
 * @evidence contracts/performance.md#efficient-algorithms Key construction includes working-directory normalization, environment/name sorting, context serialization, executable hashing and delegated cache-root lookup. Reads validate full JSON/maps and observe content/realpaths; writes normalize proof keys and serialize complete entries. Native path/query work and environment/context/record/file bytes contribute cost; a valid hit avoids evaluation without establishing an unmeasured launch-time ranking.
 * @evidence contracts/performance.md#reuse-equivalent-work Entries share only fully keyed evaluations whose declared inputs still match; incomplete or contradictory fingerprints refuse persistence rather than reviving an unproved answer.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Default JSON entries and staging leftovers are eligible for single-file pruning subject to its interval/protection/error policy; explicit roots remain caller-owned. Hits attempt usage refresh, and writes attempt staging removal in finally. Cleanup or later pruning can fail; no unconditional deletion, entry-count or byte ceiling is supplied here.
 */
var PluginDescriptorEvaluationCache;
(function (PluginDescriptorEvaluationCache) {
    /**
     * Where the answer for one evaluation lives, or `null` when no cache root can
     * be resolved, either runtime cannot be identified, or `NODE_OPTIONS` carries
     * anything other than trusted `--require`/`-r` preloads
     * (`TrustedNodeOptions`).
     *
     * @param props.projectRoot The project whose cache root holds the entry.
     * @param props.cacheDir The plugin cache directory the caller selected.
     * @param props.request The resolved descriptor module.
     * @param props.context The factory context the descriptor is invoked with.
     * @param props.cwd The working directory passed to the actual evaluator.
     * @param props.env The complete environment the evaluation runs under.
     * @param props.runtime The runtime executable that evaluates it.
     * @param props.additionalRuntime Selected Node executable exposed to the
     *   descriptor and used by ttsx/config loaders, when distinct from runtime.
     * @param props.expectedPreloadGraph Evaluator startup paths to match against
     *   the caller's current graph before publication.
     * @param props.version This ttsc build's version.
     * @evidence contracts/common.md#principled-implementation Canonical identity includes factory context, normalized evaluator working directory, sorted effective environment, fresh content/lexical/physical proof of both actual runtime authorities and the trusted-preload key part when NODE_OPTIONS is non-empty; untrusted preloads, `--import`, other `NODE_OPTIONS` flags and unreadable runtimes cannot select a reusable entry.
     * @evidence contracts/common.md#clear-and-simple-design The locator delegates cache-root policy and runtime observation, then constructs only the descriptor entry identity.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unidentifiable runtime/storage returns null for uncached evaluation rather than weakening the key or selecting a fixture-specific runtime.
     * @evidence contracts/common.md#meaningful-documentation Native JSDoc identifies every key premise and null result; parameter entries and separate tags follow the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Native realpath/stat and path.resolve/join preserve executable, working-directory and cache paths; environment ordering is lexical map data, not shell syntax.
     * @evidence contracts/performance.md#efficient-algorithms Environment entries are merged/filtered/sorted by name bytes; context and key fields are serialized and hashed. Primary/secondary executable observation uses bounded read buffers but native metadata/path and escaping identity text also cost work; identical supplied spellings share one proof. Delegated root selection can walk ancestors/read manifests and inspect cache layout, so environment/runtime bytes are not the complete cost dimensions.
     * @evidence contracts/performance.md#reuse-equivalent-work The key shares only evaluations with identical descriptor/context/working-directory/environment/runtime/version authorities; observed source state is separately checked by read.
     *
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The locator stores no handle or historical entry population; executable observation owns its transient descriptor/close attempt and returns an unproved result on failure. Serialized key/context and returned path transfer without freezing mutable caller authority; persistence/pruning own stored entry lifetime.
     */
    function locate(props) {
        const environment = SidecarEnvironment_1.SidecarEnvironment.merge(props.env);
        const preloadKey = TrustedNodeOptions_1.TrustedNodeOptions.key({
            cwd: props.cwd,
            env: environment,
            runtime: props.runtime,
            expectedPreloadGraph: props.expectedPreloadGraph,
            identities: props.identities,
        });
        if (preloadKey === null)
            return null;
        const runtime = runtimeIdentity(props.runtime, props.identities);
        if (runtime === null)
            return null;
        const additionalRuntime = props.additionalRuntime === undefined
            ? undefined
            : props.additionalRuntime === props.runtime
                ? runtime
                : runtimeIdentity(props.additionalRuntime, props.identities);
        if (additionalRuntime === null)
            return null;
        let root;
        try {
            root = (0, resolveSourceBuildCachePaths_1.resolveSourceBuildCachePaths)(props.projectRoot, props.cacheDir, environment).root;
        }
        catch {
            return null;
        }
        const key = node_crypto_1.default
            .createHash("sha256")
            .update(JSON.stringify([
            FORMAT,
            props.version,
            node_path_1.default.resolve(props.request),
            props.context,
            node_path_1.default.resolve(props.cwd),
            // A ttsx child carries its run's own channels, which name that run's
            // directories; keying them missed every evaluation of every run
            // (samchon/ttsc#1852). They and the reporting switches select no
            // answer, which the recorded module reads prove.
            Object.entries(environment)
                .filter((entry) => entry[1] !== undefined &&
                !runtimeBuildEnvironment_1.runtimeBuildEnvironment.unkeyed(entry[0]))
                .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0),
            runtime,
            additionalRuntime,
            ...(preloadKey === "" ? [] : [preloadKey]),
        ]))
            .digest("hex");
        return node_path_1.default.join(root, SourceBuildCacheLayout_1.SourceBuildCacheLayout.DESCRIPTOR_CACHE_DIRNAME, `${key}.json`);
    }
    PluginDescriptorEvaluationCache.locate = locate;
    /**
     * The recorded answer when its validated content/realpath projections match
     * fresh observations, otherwise `null` meaning "evaluate the descriptor".
     * Declared external content need not have a separately observed realpath;
     * sequential matching is not atomic and unavailable null values do not
     * distinguish every failure cause.
     *
     * @evidence contracts/common.md#principled-implementation Record/format validation, complete-observation status and bidirectional current hash/realpath projections require nonempty fingerprint data before returning the evaluation. Producer-declared external content and separately observed physical targets remain distinct premises, not a complete-world identity certificate.
     * @evidence contracts/common.md#clear-and-simple-design The reader answers only valid-entry or null; real descriptor execution remains the caller's response to a miss.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unreadable, malformed or changed entries become misses, without accepting stale descriptor data because the file exists.
     * @evidence contracts/common.md#meaningful-documentation Native JSDoc states the exact observation-state condition and null fallback, with separate acknowledgment prose under the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Current native hash/realpath observations preserve content and physical selection independently, including symlink/junction retargeting.
     * @evidence contracts/performance.md#efficient-algorithms After JSON validation, recorded positives group bounded directory observations that can replace separate native kind and path work for exact ordinary entries. Full file hashing and the remaining native observations still run. A hit refreshes usage metadata and avoids child evaluation.
     * @evidence contracts/performance.md#reuse-equivalent-work Recorded content and physical-path projections must match current observations and the content map must be nonempty. An optional caller-owned phase map receives the just-observed content hashes and realpaths so the caller's immediate post-evaluation merge does not re-observe the same paths; the map is never retained here. External declarations can contribute content without separate physical observations; this is the existing proof scope, not atomic or complete-world equivalence.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The returned parsed data belongs to the caller; recordCacheFileUse attempts disk-entry last-use refresh for pruning and can skip or fail, with no global in-memory answer map.
     */
    function read(file, observed) {
        let entry;
        try {
            entry = JSON.parse(node_fs_1.default.readFileSync(file, "utf8"));
        }
        catch {
            return null;
        }
        if (!isEntry(entry) || entry.format !== FORMAT)
            return null;
        const hashed = Object.keys(entry.proof.hashes);
        if (hashed.length === 0)
            return null;
        const phase = HostInputObservationPhase_1.HostInputObservationPhase.isPhase(observed)
            ? observed
            : HostInputObservationPhase_1.HostInputObservationPhase.create();
        HostInputObservationPhase_1.HostInputObservationPhase.observeRecordedFiles(entry.proof.realpaths, entry.proof.hashes, phase);
        const currentHashes = (0, hashHostInputPaths_1.hashHostInputPaths)(hashed, phase);
        const currentRealpaths = sameMap(entry.proof.hashes, currentHashes)
            ? (0, realpathHostInputPaths_1.realpathHostInputPaths)(Object.keys(entry.proof.realpaths), phase)
            : null;
        if (observed !== undefined &&
            !HostInputObservationPhase_1.HostInputObservationPhase.isPhase(observed)) {
            for (const [key, value] of phase.hashes)
                observed.hashes.set(key, value);
            for (const [key, value] of phase.realpaths)
                observed.realpaths.set(key, value);
        }
        if (currentRealpaths === null ||
            !sameMap(entry.proof.realpaths, currentRealpaths))
            return null;
        (0, recordCacheFileUse_1.recordCacheFileUse)(file);
        return entry.evaluation;
    }
    PluginDescriptorEvaluationCache.read = read;
    /**
     * Record an evaluation's answer with the state it was computed from.
     *
     * The state is the one the evaluation proved while it ran, never a reading
     * taken now: hashing the inputs here would pair the answer with a state it
     * may not have been computed from. An evaluation input without both proofs
     * leaves nothing that could prove the entry later, so nothing is recorded,
     * and neither is a fingerprint declaration no proof can use, nor the answer
     * of a descriptor lacking its explicit external-read declaration
     * (`declaresHostInputReads`). Declaration completeness still depends on the
     * producer; this writer cannot detect omitted reads. The owning runtime must
     * explicitly finish its observations; a partial side channel cannot establish
     * the population. A write failure only costs the next launch an evaluation.
     *
     * `defaultWorkspaceRoot` is supplied only when the caller selected default
     * storage. Its ownership marker precedes the first answer, so a later root
     * search does not mistake this newly populated cache for an older orphan. The
     * answer uses the marker's returned physical spelling to avoid the original
     * alias. That spelling is not a retained directory handle: placement still
     * requires the resulting path to remain stable through publication.
     *
     * @evidence contracts/common.md#principled-implementation Persistence requires explicit external-read declarations, the producer's complete-observation flag and both recorded states for evaluation inputs; conflicting declared content refuses publication. A caller-authorized default root is marked before publication, subject to the resulting native path remaining stable.
     * @evidence contracts/common.md#clear-and-simple-design One writer assembles proof and publishes the copied serialization while the loader decides whether printed side effects permit caching.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Fresh hashing is not used to bless a past answer, and missing or contradictory declaration proof refuses a write rather than compensating with guesses.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain evaluation-time identity, non-persistable inputs, best-effort writing and the caller's default-root authority before the tags.
     * @evidence contracts/portability.md#os-neutral-implementation Native path operations and the shared physical-root marker precede same-directory staging/rename without OS-specific shell publication.
     * @evidence contracts/performance.md#efficient-algorithms Input path normalization/Set deduplication and declared key/value checks assemble proof without rereading source bytes. Full entry serialization, native root/marker/directory publication, staging write/rename and cleanup still cost path/key/context/record bytes and native queries; copied proof maps and serialized text coexist transiently.
     * @evidence contracts/performance.md#reuse-equivalent-work Recorded evaluation states and producer-declared external content are persisted under the locate key. A declaration conflicting with an observed content value refuses the write; otherwise extra declared content is added without manufacturing a physical observation.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Publication transfers the JSON entry to its cache-root owner and finally attempts temporary staging removal. Cleanup errors are tolerated and default pruning has interval/protection/failure limits; explicit roots stay caller-owned. Entry/staging bytes scale with full serialization, with no independent byte/count bound or guaranteed reclamation here.
     */
    function write(file, evaluation, defaultWorkspaceRoot) {
        if (evaluation.observationsComplete !== true ||
            !(0, declaresHostInputReads_1.declaresHostInputReads)(evaluation.descriptor))
            return;
        const hashes = {};
        const realpaths = {};
        for (const input of new Set(evaluation.inputs.map((input) => node_path_1.default.resolve(input)))) {
            if (!Object.prototype.hasOwnProperty.call(evaluation.hostInputHashes, input) ||
                !Object.prototype.hasOwnProperty.call(evaluation.hostInputRealpaths, input))
                return;
            hashes[input] = evaluation.hostInputHashes[input];
            realpaths[input] = evaluation.hostInputRealpaths[input];
        }
        const declared = declaredFingerprints(evaluation.descriptor);
        if (declared === null)
            return;
        for (const [input, hash] of Object.entries(declared)) {
            if (Object.prototype.hasOwnProperty.call(hashes, input) &&
                hashes[input] !== hash)
                return;
            // The descriptor's fingerprint of a file it read itself proves its
            // content; the physical path is proven only for what the evaluation saw.
            hashes[input] = hash;
        }
        if (Object.keys(hashes).length === 0)
            return;
        const entry = {
            evaluation,
            format: FORMAT,
            proof: { hashes, realpaths },
        };
        let output = file;
        if (defaultWorkspaceRoot !== undefined) {
            if (node_path_1.default.dirname(file) !==
                node_path_1.default.join(defaultWorkspaceRoot, SourceBuildCacheLayout_1.SourceBuildCacheLayout.DESCRIPTOR_CACHE_DIRNAME))
                return;
            try {
                const physicalRoot = SourceBuildCacheLayout_1.SourceBuildCacheLayout.markDefaultWorkspaceCacheRoot(defaultWorkspaceRoot);
                output = node_path_1.default.join(physicalRoot, SourceBuildCacheLayout_1.SourceBuildCacheLayout.DESCRIPTOR_CACHE_DIRNAME, node_path_1.default.basename(file));
            }
            catch {
                return;
            }
        }
        const staging = `${output}.${process.pid}.${node_crypto_1.default.randomUUID()}.tmp`;
        try {
            node_fs_1.default.mkdirSync(node_path_1.default.dirname(output), { recursive: true });
            // Written beside the entry and renamed, so a reader never sees a partial
            // entry that happens to parse.
            node_fs_1.default.writeFileSync(staging, JSON.stringify(entry), "utf8");
            node_fs_1.default.renameSync(staging, output);
        }
        catch {
            // The cache is an optimization over an evaluation that still works.
        }
        finally {
            try {
                node_fs_1.default.rmSync(staging, { force: true });
            }
            catch {
                // Best-effort staging cleanup cannot replace descriptor evaluation.
            }
        }
    }
    PluginDescriptorEvaluationCache.write = write;
    /**
     * Entry format tag. Moves when the entry shape or its proof rule changes, so
     * an entry written under another rule is evaluated again.
     */
    // Earlier generations could prove a selected file's disappearance as a
    // missing candidate, so their apparently complete proofs are not reusable.
    const FORMAT = "ttsc-descriptor-evaluation-v8";
    /**
     * The runtime executable as the key names it: its physical path with the
     * content digest and bracketed lexical/physical metadata, so replaced bytes
     * cannot reuse an evaluation by restoring size/timestamps. Null is unproved.
     */
    function runtimeIdentity(runtime, identities) {
        return (0, runtimeExecutableIdentity_1.runtimeExecutableIdentity)(runtime, identities) ?? null;
    }
    /**
     * The fingerprints a descriptor declared for the files it read itself
     * (`hostInputHashes`), keyed by resolved path, or `null` when the declaration
     * is not one a proof can use.
     */
    function declaredFingerprints(descriptor) {
        const declared = descriptor
            .hostInputHashes;
        if (typeof declared !== "object" || declared === null)
            return null;
        const output = {};
        for (const [file, hash] of Object.entries(declared)) {
            if (!node_path_1.default.isAbsolute(file) || (hash !== null && typeof hash !== "string"))
                return null;
            output[node_path_1.default.resolve(file)] = hash;
        }
        return output;
    }
    function isEntry(value) {
        if (typeof value !== "object" || value === null)
            return false;
        const entry = value;
        const evaluation = entry.evaluation;
        return (typeof entry.format === "string" &&
            typeof entry.proof === "object" &&
            entry.proof !== null &&
            isStateMap(entry.proof.hashes) &&
            isStateMap(entry.proof.realpaths) &&
            typeof evaluation === "object" &&
            evaluation !== null &&
            evaluation.observationsComplete === true &&
            isStateMap(evaluation.hostInputHashes) &&
            isStateMap(evaluation.hostInputRealpaths) &&
            Array.isArray(evaluation.inputs) &&
            evaluation.inputs.every((input) => typeof input === "string"));
    }
    function isStateMap(value) {
        return (typeof value === "object" &&
            value !== null &&
            !Array.isArray(value) &&
            Object.values(value).every((state) => state === null || typeof state === "string"));
    }
    /**
     * Whether two snapshots describe the same state, compared both ways: a key
     * the fresh snapshot lacks means the two were taken over different sets.
     */
    function sameMap(recorded, current) {
        const keys = Object.keys(recorded);
        if (keys.length !== Object.keys(current).length)
            return false;
        return keys.every((key) => Object.prototype.hasOwnProperty.call(current, key) &&
            recorded[key] === current[key]);
    }
})(PluginDescriptorEvaluationCache || (exports.PluginDescriptorEvaluationCache = PluginDescriptorEvaluationCache = {}));
//# sourceMappingURL=PluginDescriptorEvaluationCache.js.map