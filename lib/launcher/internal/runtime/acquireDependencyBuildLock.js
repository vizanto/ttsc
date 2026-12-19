"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.acquireDependencyBuildLock = acquireDependencyBuildLock;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const isContendedCandidateRename_1 = require("../../../internal/isContendedCandidateRename");
const DependencyBuildGeneration_1 = require("./DependencyBuildGeneration");
const DependencyBuildLockProtocol_1 = require("./DependencyBuildLockProtocol");
const RuntimeFilesystem_1 = require("./RuntimeFilesystem");
/**
 * Atomically acquire the current generation of a dependency build lock, or
 * `null` when another process already holds it or the candidate loses its
 * publication race. Unexpected filesystem errors propagate. Publication assumes
 * a preserved lock namespace and a noncolliding generated candidate identity.
 * Existing lock and retirement entries must be ordinary directories. Native
 * failures before/after rename can leave persisted state: finally attempts
 * candidate removal, and a cleanup error can propagate after current was
 * published but before a lease reaches the caller.
 *
 * @evidence contracts/common.md#principled-implementation The lock root and retirement directory refuse existing aliases before allocation. A private candidate contains its generation and owner before rename publishes current; a nonempty held directory prevents replacement.
 * @evidence contracts/common.md#clear-and-simple-design Candidate preparation, native rename publication and finally removal attempts define one acquisition operation; layout and contention classification use shared owners.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Acquisition uses a real atomic filesystem boundary rather than an empty-owner window, fixture schedule or ignored unexpected error.
 * @evidence contracts/common.md#meaningful-documentation Native prose documents null contention and propagated errors, while the cleanup comment explains why the private candidate cannot select current or another contender.
 * @evidence contracts/portability.md#os-neutral-implementation Node fs/path supply native directory operations; isContendedCandidateRename owns supported Windows and POSIX contention codes instead of this operation guessing from an OS label.
 * @evidence contracts/performance.md#efficient-algorithms Fixed operation count still pays path text/parent depth, generation entropy/hex, hostname/pid/timestamp JSON bytes and native create/write/rename/removal. No tombstone-history scan or holder wait is performed here; native latency and cleanup entry work are not constant-time certificates.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Acquisition changes lock ownership and cannot reuse a past lease; the higher-level build coordinator owns shared compilation.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources Finally attempts candidate cleanup; returning a successful lease transfers current to its holder. Cleanup failure can leave a candidate or published current before caller lease transfer, and forced termination can strand state. Recovery/container removal own later reclamation; this call has no historical quota or cleanup deadline.
 */
function acquireDependencyBuildLock(lockDir) {
    ensureDependencyLockRoot(lockDir);
    const generation = DependencyBuildGeneration_1.DependencyBuildGeneration.newDependencyGeneration();
    const candidateDir = node_path_1.default.join(lockDir, `candidate-${generation}`);
    node_fs_1.default.mkdirSync(candidateDir);
    try {
        node_fs_1.default.writeFileSync(node_path_1.default.join(candidateDir, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_GENERATION_FILE), `${generation}\n`, { encoding: "utf8", flag: "wx" });
        writeDependencyLockOwner(candidateDir, generation);
        const currentDir = node_path_1.default.join(lockDir, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_CURRENT_DIR);
        try {
            node_fs_1.default.renameSync(candidateDir, currentDir);
        }
        catch (error) {
            if (RuntimeFilesystem_1.RuntimeFilesystem.isMissingPathError(error) ||
                (0, isContendedCandidateRename_1.isContendedCandidateRename)(error)) {
                return null;
            }
            throw error;
        }
        return { generation };
    }
    finally {
        // The candidate prefix cannot name `current`; exclusive ownership of this
        // created candidate and noncolliding generations remain protocol premises.
        node_fs_1.default.rmSync(candidateDir, { force: true, recursive: true });
    }
}
function ensureDependencyLockRoot(lockDir) {
    const retired = node_path_1.default.join(lockDir, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_RETIRED_DIR);
    for (const candidate of [lockDir, retired]) {
        const entry = node_fs_1.default.lstatSync(candidate, { throwIfNoEntry: false });
        if (entry !== undefined && !entry.isDirectory())
            throw new Error(`ttsx: unsafe dependency lock directory: ${candidate}`);
    }
    node_fs_1.default.mkdirSync(retired, { recursive: true });
}
function writeDependencyLockOwner(generationDir, generation) {
    node_fs_1.default.writeFileSync(node_path_1.default.join(generationDir, DependencyBuildLockProtocol_1.DependencyBuildLockProtocol.DEP_BUILD_LOCK_OWNER_FILE), `${JSON.stringify({
        generation,
        hostname: node_os_1.default.hostname(),
        pid: process.pid,
        startedAt: new Date().toISOString(),
    })}\n`, "utf8");
}
//# sourceMappingURL=acquireDependencyBuildLock.js.map