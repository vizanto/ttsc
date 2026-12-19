"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompilationSnapshot = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const createProjectTempDirectory_1 = require("../../internal/createProjectTempDirectory");
const SidecarEnvironment_1 = require("./sharedHost/SidecarEnvironment");
/**
 * Own one read-once compiler view across sequential native stages. Its private
 * document stores actual compiler text and lookup answers, including absence;
 * each invocation starts empty and removes its storage after its final stage.
 * Disk freshness remains a separate cache-admission decision.
 *
 * @evidence contracts/common.md#principled-implementation A unique invocation ID and versioned private document share first-read answers through the driver's supported VFS, without changing source paths or the selected compiler.
 * @evidence contracts/common.md#clear-and-simple-design One synchronous owner brackets the sequential compiler operation and its transport cleanup.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The driver consumes real captured text; no filesystem methods or compiler internals are replaced.
 * @evidence contracts/common.md#meaningful-documentation Prose states read-once semantics, sequential stage ownership, absence and independent freshness admission.
 * @evidence contracts/portability.md#os-neutral-implementation Native temporary-directory creation and path APIs own transport; environment merging preserves Windows key semantics.
 * @evidence contracts/performance.md#efficient-algorithms Construction writes an empty document; each native stage parses prior captured text/predicates and dirty flushes encode and write the complete reached population. Normal UTF-8 remains plain text, while invalid UTF-8 is encoded losslessly and decoded once per stage.
 * @evidence contracts/performance.md#reuse-equivalent-work Only stages of this invocation share captured answers; unrelated invocations have fresh IDs and documents.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The synchronous owner attempts identity-checked cleanup after success or failure; native captured bytes have no population cap. A failed initial identity read or cleanup can leave storage behind; cleanup failure retains the original thrown error or completed result.
 */
var CompilationSnapshot;
(function (CompilationSnapshot) {
    CompilationSnapshot.ENV = "TTSC_COMPILATION_SNAPSHOT";
    /**
     * Run sequential native stages with a new invocation-owned input document.
     * The supplied environment is copied; same-directory identity guards cleanup,
     * and cleanup failure retains the operation error or completed result.
     *
     * @evidence contracts/common.md#principled-implementation A unique invocation ID and versioned private document share first-read answers through the driver's supported VFS, without changing source paths or the selected compiler.
     * @evidence contracts/common.md#clear-and-simple-design One synchronous owner brackets the sequential compiler operation and its transport cleanup.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The driver consumes real captured text; no filesystem methods or compiler internals are replaced.
     * @evidence contracts/common.md#meaningful-documentation Prose states read-once semantics, sequential stage ownership, absence and independent freshness admission.
     * @evidence contracts/portability.md#os-neutral-implementation Native temporary-directory creation and path APIs own transport; environment merging preserves Windows key semantics.
     * @evidence contracts/performance.md#efficient-algorithms Construction writes an empty document; each native stage parses prior captured text/predicates and dirty flushes encode and write the complete reached population. Normal UTF-8 remains plain text, while invalid UTF-8 is encoded losslessly and decoded once per stage.
     * @evidence contracts/performance.md#reuse-equivalent-work Only stages of this invocation share captured answers; unrelated invocations have fresh IDs and documents.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The synchronous owner attempts identity-checked cleanup after success or failure; native captured bytes have no population cap. A failed initial identity read or cleanup can leave storage behind; cleanup failure retains the original thrown error or completed result.
     */
    function run(environment, projectRoot, additionalProjectRoots, operation) {
        const directory = (0, createProjectTempDirectory_1.createProjectTempDirectory)("ttsc-input-snapshot-", projectRoot, additionalProjectRoots);
        const ownership = node_fs_1.default.lstatSync(directory);
        let completed;
        let failed = false;
        let failure;
        try {
            const file = node_path_1.default.join(directory, "inputs.json");
            node_fs_1.default.writeFileSync(file, JSON.stringify({
                version: 1,
                id: node_crypto_1.default.randomUUID(),
                reads: {},
                files: {},
                directories: {},
                entries: {},
                realpaths: {},
                stats: {},
            }));
            const env = SidecarEnvironment_1.SidecarEnvironment.merge(environment, { [CompilationSnapshot.ENV]: file });
            completed = operation(env);
            return completed;
        }
        catch (error) {
            failed = true;
            failure = error;
            throw error;
        }
        finally {
            try {
                const current = node_fs_1.default.lstatSync(directory);
                if (!current.isDirectory() ||
                    current.isSymbolicLink() ||
                    current.dev !== ownership.dev ||
                    current.ino !== ownership.ino)
                    throw new Error("Compilation snapshot directory ownership changed");
                node_fs_1.default.rmSync(directory, { recursive: true });
            }
            catch (error) {
                if (failed)
                    throw new AggregateError([failure, error], "Compilation snapshot and cleanup failed", { cause: failure });
                throw new AggregateError([completed, error], "Compilation completed but snapshot cleanup failed", { cause: completed });
            }
        }
    }
    CompilationSnapshot.run = run;
})(CompilationSnapshot || (exports.CompilationSnapshot = CompilationSnapshot = {}));
//# sourceMappingURL=CompilationSnapshot.js.map