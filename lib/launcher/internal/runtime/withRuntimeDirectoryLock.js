"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.withRuntimeDirectoryLock = withRuntimeDirectoryLock;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const HeldTerminationSignals_1 = require("../../../internal/HeldTerminationSignals");
const resolvePhysicalPath_1 = require("../../../internal/pathIdentity/resolvePhysicalPath");
const runHoldingLock_1 = require("../../../internal/runHoldingLock");
const systemTempOutsideProject_1 = require("../../../internal/systemTempOutsideProject");
const DependencyBuildLockProtocol_1 = require("./DependencyBuildLockProtocol");
const RuntimeFilesystem_1 = require("./RuntimeFilesystem");
const acquireDependencyBuildLock_1 = require("./acquireDependencyBuildLock");
const inspectDependencyBuildLock_1 = require("./inspectDependencyBuildLock");
const reclaimDependencyBuildLock_1 = require("./reclaimDependencyBuildLock");
const releaseDependencyBuildLock_1 = require("./releaseDependencyBuildLock");
/**
 * Serialize a runtime-directory claim with `ttsc clean` over the same root.
 *
 * The existing fenced directory-lock protocol publishes a complete owner record
 * before acquisition and retires exactly the generation it held. Its lock lives
 * beside the runtime root, so clean can remove the root without removing the
 * coordination point. The shared inspector selects active/abandoned states:
 * valid owner records use conservative host/pid probes; a readable generation
 * lacking a valid owner can also become abandoned under its stale-age policy.
 * That latter policy is not a native certificate that a process died.
 * Acquisition waits use the dependency-build elapsed-time policy rather than a
 * hard completion bound on native IO, work or retirement.
 *
 * Retirement may separately wait for peer filesystem handles; that release path
 * has no independent deadline. Participants must use the same stable physical
 * namespace and valid records. A physical spelling is not a held directory
 * handle. Native acquisition or cleanup failure can leave persisted
 * candidate/current state; this wrapper does not roll back a failed acquisition
 * before it returns a lease.
 *
 * @param runtimeRoot The runtime directory, in any filesystem spelling.
 * @param work A synchronous claim or clean operation under the lock.
 * @param systemProjectRoots Consumer boundaries when the root is managed system
 *   storage. The actual sibling lock and its mutation paths are requalified
 *   before acquisition, reclamation and release.
 * @returns What `work` returned.
 * @evidence contracts/common.md#principled-implementation Resolving the observed physical root selects the cooperative sibling lock; managed callers qualify that root and the exact lock, current and retired paths before each lock mutation. Work executes only after a returned lease. Inspector-authorized recovery retires its observed generation without claiming every abandonment decision proves native process death.
 * @evidence contracts/common.md#clear-and-simple-design One synchronous wrapper coordinates root identity, bounded acquisition polling and finally release while delegating the fenced protocol and work/error precedence to shared owners.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The wrapper follows the actual inspector state and generation fence rather than bypassing a recognized active owner. Missing valid ownership follows the shared stale-age policy; work errors retain precedence through runHoldingLock.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain the sibling coordination point, acquisition timeout and unbounded peer-handle retirement; parameters identify native root spelling and synchronous work ownership.
 * @evidence contracts/portability.md#os-neutral-implementation The shared filesystem identity resolver selects the native physical root and path constructs its sibling lock; retirement isolates platform rename/handle behavior without assuming case policy from an OS name.
 * @evidence contracts/performance.md#efficient-algorithms Identity/path text and native observations precede polling. Attempts add candidate/generation/hostname record bytes, filesystem IO and inspector probes; contention waits use the shared Atomics.wait, which sets held termination listeners aside, and each attempt avoids retired-history scans; the release collects history once. Work is caller-defined and retirement can wait independently; the wall-clock acquisition check does not bound blocking native calls or work.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Distinct claim and clean effects must serialize but cannot share a completed work result; each caller supplies its own synchronous effect.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources One sleeper and a returned lease belong to the invocation; finally attempts retirement, with no independent peer-handle release deadline. Acquisition failures can leave persisted state before lease transfer. Release collects every tombstone whose holder and observers are provably done, so the sibling lock keeps only the history live processes still guard; candidates stranded by forced termination stay until container removal.
 */
function withRuntimeDirectoryLock(runtimeRoot, work, systemProjectRoots) {
    const physicalRoot = (0, resolvePhysicalPath_1.resolvePhysicalPath)(node_path_1.default.resolve(runtimeRoot));
    const lockDir = `${physicalRoot}.lock`;
    const requireSystemLock = () => {
        if (systemProjectRoots === undefined)
            return;
        if (runtimeRoot !== physicalRoot ||
            !node_fs_1.default.lstatSync(runtimeRoot).isDirectory() ||
            RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(runtimeRoot) !== physicalRoot ||
            !systemTempOutsideProject_1.systemTempOutsideProject.allowsChild(runtimeRoot, systemProjectRoots))
            throw new Error(`ttsx: unsafe system runtime cache directory: ${runtimeRoot}`);
        for (const candidate of [
            lockDir,
            node_path_1.default.join(lockDir, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_CURRENT_DIR),
            node_path_1.default.join(lockDir, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_RETIRED_DIR),
        ]) {
            const entry = node_fs_1.default.lstatSync(candidate, { throwIfNoEntry: false });
            if (!systemTempOutsideProject_1.systemTempOutsideProject.allowsChild(candidate, systemProjectRoots) ||
                (entry !== undefined &&
                    (!entry.isDirectory() ||
                        RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(candidate) !== candidate)))
                throw new Error(`ttsx: unsafe system runtime lock: ${candidate}`);
        }
    };
    const startedAt = Date.now();
    const sleeper = new Int32Array(new SharedArrayBuffer(4));
    for (;;) {
        requireSystemLock();
        const lease = (0, acquireDependencyBuildLock_1.acquireDependencyBuildLock)(lockDir);
        if (lease !== null) {
            return (0, runHoldingLock_1.runHoldingLock)(work, () => {
                requireSystemLock();
                if (!(0, releaseDependencyBuildLock_1.releaseDependencyBuildLock)(lockDir, lease)) {
                    throw new Error(`runtime directory lock was not released: ${lockDir}`);
                }
            }, (error) => {
                process.emitWarning(`runtime directory lock release failed at ${lockDir}: ${error instanceof Error ? error.message : String(error)}`, { code: "TTSC_RUNTIME_DIRECTORY_LOCK_RELEASE" });
            });
        }
        const now = Date.now();
        const observed = (0, inspectDependencyBuildLock_1.inspectDependencyBuildLock)(lockDir, now);
        if (observed.state === "abandoned") {
            requireSystemLock();
            (0, reclaimDependencyBuildLock_1.reclaimDependencyBuildLock)(lockDir, observed.fence);
        }
        if (Date.now() - startedAt >=
            DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_WAIT_MS) {
            throw new Error(`runtime directory lock did not become available at ${lockDir}: ${observed.state === "active" ? observed.owner : "no holder could be observed"}`);
        }
        HeldTerminationSignals_1.HeldTerminationSignals.wait(sleeper, 0, 0, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_POLL_MS);
    }
}
//# sourceMappingURL=withRuntimeDirectoryLock.js.map