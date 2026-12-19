"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DependencyBuildGeneration = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const RuntimeEmitBundle_1 = require("../../../compiler/internal/build/RuntimeEmitBundle");
const resolvePhysicalPath_1 = require("../../../internal/pathIdentity/resolvePhysicalPath");
/**
 * Generations of the ttsx dependency cache: immutable emit directories and the
 * marker that publishes one of them.
 *
 * Under cooperative cache ownership and noncolliding generation ids, a build
 * writes a fresh `gen-<id>` directory before swapping the marker. Successful
 * publication pairs one marker with that build's emit; immutable generation
 * retention and stable native layout remain caller premises, not a guarantee
 * against external deletion, mutation or crash durability failure.
 *
 * @evidence contracts/common.md#principled-implementation Fresh generation directories and a generation-bearing marker bind one successful publication to its build under cooperative ownership and noncolliding ids, avoiding in-place reader generation replacement under those premises.
 * @evidence contracts/common.md#clear-and-simple-design The namespace groups the built-project record, marker representation and generation filesystem helpers around one publication concern.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Generation identity and real emit presence replace in-place shared writes; no consumer name or expected output certifies a completed build.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs distinguish publication from immutable-retention and native-layout premises; record members explain source-root context, output records and format options without property tags.
 * @evidence contracts/portability.md#os-neutral-implementation Native path joins and fs queries preserve host paths; the shared physical-identity resolver handles links and filesystem case capabilities without deriving them from the OS label.
 *
 * @evidenceExclude contracts/performance.md#efficient-algorithms This namespace defines publication helpers and records; algorithm choices belong to its individual operations and the producer.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This grouping owns no build-request cache; the generation marker and build coordinator determine when completed emit can be shared.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The namespace retains no historical generation index; the dependency container owner reclaims emitted directories.
 */
var DependencyBuildGeneration;
(function (DependencyBuildGeneration) {
    /**
     * The immutable emit directory of one build generation under `cacheDir`.
     * Callers supply a generated or validated generation identifier.
     *
     * @evidence contracts/common.md#principled-implementation Prefixing a validated hex generation with gen- maps one publication identity to its immutable directory beneath the owning cache.
     * @evidence contracts/common.md#clear-and-simple-design One path constructor keeps the writer and reader's generation layout identical.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The layout follows the generation protocol and does not special-case a project or expected emit location.
     * @evidence contracts/common.md#meaningful-documentation Native prose states immutable location and the caller's identifier-validation responsibility.
     * @evidence contracts/portability.md#os-neutral-implementation path.join constructs the host-native child path; generation hex contains no native separator or drive syntax.
     * @evidence contracts/performance.md#efficient-algorithms Joining two path components costs their character lengths without filesystem traversal.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This deterministic spelling helper owns no request coordinator or completed build cache.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned path acquires no directory or handle.
     */
    function dependencyGenerationDir(cacheDir, generation) {
        return node_path_1.default.join(cacheDir, `gen-${generation}`);
    }
    DependencyBuildGeneration.dependencyGenerationDir = dependencyGenerationDir;
    /**
     * A fresh random 128-bit build-generation identifier, encoded as lowercase
     * hex.
     *
     * @evidence contracts/common.md#principled-implementation Sixteen cryptographically random bytes supply a probabilistically distinct generation identity compatible with the lock and emit basename validators.
     * @evidence contracts/common.md#clear-and-simple-design One generator supplies the same fixed representation to build publication and lock fencing.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Random generation identity avoids recycled pid or fixture-derived identity substitutions.
     * @evidence contracts/common.md#meaningful-documentation Native prose states randomness, bit width and lowercase hex encoding without claiming guaranteed uniqueness.
     *
     * @evidenceExclude contracts/portability.md#os-neutral-implementation This fixed byte-to-hex calculation carries no native filesystem or process representation.
     *
     * @evidence contracts/performance.md#efficient-algorithms One 16-byte native cryptographic draw and hex encoding have fixed output size; native entropy latency or failure is not bounded by that byte count. No generation history is scanned.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Every acquisition needs a new identity; reusing a prior draw would violate the generation premise.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The call returns a small identifier and retains no random buffer or native handle.
     */
    function newDependencyGeneration() {
        return node_crypto_1.default.randomBytes(16).toString("hex");
    }
    DependencyBuildGeneration.newDependencyGeneration = newDependencyGeneration;
    /**
     * True for a well-formed lowercase 128-bit hex build generation. This
     * validates representation, not ownership or publication completion.
     *
     * @evidence contracts/common.md#principled-implementation A string guard and anchored 32-hex pattern enforce the generation representation before an untrusted marker becomes a directory component.
     * @evidence contracts/common.md#clear-and-simple-design One type predicate shares exact syntax between marker reads and retirement without conflating syntax with ownership.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The validator recognizes the protocol grammar rather than known generation values or fixture identifiers.
     * @evidence contracts/common.md#meaningful-documentation Native prose states lowercase width and the limits of representation validation.
     *
     * @evidenceExclude contracts/portability.md#os-neutral-implementation Hex grammar is platform-independent and performs no native path or process operation.
     *
     * @evidence contracts/performance.md#efficient-algorithms The anchored bounded repetition examines at most the fixed accepted width plus rejection boundary, with no unbounded backtracking.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A fixed-size syntax predicate supplies no expensive equivalent-request coordinator.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The predicate retains no input history or resource.
     */
    function isDependencyGeneration(value) {
        return typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
    }
    DependencyBuildGeneration.isDependencyGeneration = isDependencyGeneration;
    /**
     * Resolve build-root metadata through the runtime's shared native identity
     * owner.
     *
     * Existing roots use physical spelling. Missing paths use the surviving
     * ancestor's observed case policy; failed identity observation retains a
     * best-effort spelling so completed-build metadata remains usable.
     *
     * This root is build context, not proof of emitted source membership or
     * recursive-cleanup authority. Exact ownership uses the compiler's captured
     * emittedSources observations instead.
     *
     * @evidence contracts/common.md#principled-implementation Delegating to the launcher's shared filesystem-identity resolver aligns existing roots and its best-effort unresolved-tail rule with the served source spelling; unresolved fallback is not proof of deletion authority.
     * @evidence contracts/common.md#clear-and-simple-design The adapter keeps runtime build metadata on the same identity policy instead of implementing another case or link resolver.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Filesystem observations establish identity; no OS-name lowercasing or source-name exception substitutes for the shared resolver.
     * @evidence contracts/common.md#meaningful-documentation Native paragraphs distinguish root metadata from actual emitted-source proof and deletion authority, explaining physical resolution and its best-effort fallback.
     * @evidence contracts/portability.md#os-neutral-implementation The shared resolver observes native links and surviving-ancestor case capabilities; this adapter preserves the returned native spelling.
     * @evidence contracts/performance.md#efficient-algorithms Delegation creates a fresh identity context; path text and ancestor observations grow its maps, and native case observations may scan directory entries or invoke a Windows query. Fixed adapter steps do not bound that native work, and emitted source trees are not traversed by this adapter.
     * @evidence contracts/performance.md#reuse-equivalent-work The delegated context shares equivalent path and case observations within this invocation, then later invocations observe current filesystem state again. This adapter adds no historical identity cache or independent validity proof.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The delegated context owns call-local path/ancestor/case maps and native observations, including a possible Windows case-query child. Only the resulting string escapes after success or caught failure; the adapter holds no historical registry or directory handle.
     */
    function resolvePhysicalPath(location) {
        return (0, resolvePhysicalPath_1.resolvePhysicalPath)(location);
    }
    DependencyBuildGeneration.resolvePhysicalPath = resolvePhysicalPath;
    /**
     * True when a physical tree or explicitly selected valid bundle holds emitted
     * JavaScript. Presence does not establish source ownership.
     *
     * @evidence contracts/common.md#principled-implementation Physical traversal accepts real regular-file JavaScript and does not follow symlink leaves; explicit bundles validate their stored population before testing JavaScript names.
     * @evidence contracts/common.md#clear-and-simple-design One presence predicate selects physical traversal or explicit bundle inventory; the separate build record owns source associations.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts An unmarked generation never interprets a reserved filename as a bundle; marked missing or damaged storage cannot establish output presence.
     * @evidence contracts/common.md#meaningful-documentation Native prose defines JavaScript presence at any depth; the completion reader separately documents why presence alone does not establish ownership.
     * @evidence contracts/portability.md#os-neutral-implementation Native Dirent classification and path joins preserve host filesystem semantics; suffix grammar describes JavaScript outputs rather than host case policy.
     * @evidence contracts/performance.md#efficient-algorithms Physical storage uses an early-exit depth-first walk with active listings and recursion depth; a bundle validates its range index and streams the bounded body through a fixed buffer before projecting output names.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The caller determines immutable generation publication; this predicate does not cache a result while a build may still be writing.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Synchronous directory reads retain no handle or history; generation storage belongs to its cache container.
     */
    function emittedAnything(directory, bundledOutputs = false) {
        if (bundledOutputs)
            return (RuntimeEmitBundle_1.RuntimeEmitBundle.shared(directory)
                ?.outputs()
                .some((name) => /\.(?:[cm]?js)$/i.test(name)) ?? false);
        let entries;
        try {
            entries = node_fs_1.default.readdirSync(directory, { withFileTypes: true });
        }
        catch {
            return false;
        }
        for (const entry of entries) {
            const full = node_path_1.default.join(directory, entry.name);
            if (entry.isDirectory()) {
                if (emittedAnything(full)) {
                    return true;
                }
            }
            else if (entry.isFile() && /\.(?:[cm]?js)$/i.test(entry.name)) {
                return true;
            }
        }
        return false;
    }
    DependencyBuildGeneration.emittedAnything = emittedAnything;
})(DependencyBuildGeneration || (exports.DependencyBuildGeneration = DependencyBuildGeneration = {}));
//# sourceMappingURL=DependencyBuildGeneration.js.map