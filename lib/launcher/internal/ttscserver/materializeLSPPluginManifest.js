"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.materializeLSPPluginManifest = materializeLSPPluginManifest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const projectConsumerRoots_1 = require("../../../compiler/internal/project/projectConsumerRoots");
const createProjectTempDirectory_1 = require("../../../internal/createProjectTempDirectory");
/**
 * Write the language server's plugin manifest to a private file the Go host can
 * read.
 *
 * The file lives in a canonical temporary directory outside the selected
 * project's consumer roots. Without a selected project, the invocation
 * directory supplies the boundary. The file is created exclusively with POSIX
 * mode 0600. Windows access follows the temporary directory's inherited ACL;
 * that mode does not establish an ACL guarantee. The native child consumes the
 * file and `dispose` removes the directory after the invocation. A failed
 * disposal can be retried; forced termination can prevent either cleanup owner
 * from running.
 *
 * @evidence contracts/common.md#principled-implementation A unique canonical directory and exclusive file creation bind one serialized selection to one invocation; removal belongs to both the consuming child and the launcher's final disposal boundary.
 * @evidence contracts/common.md#clear-and-simple-design The returned path and disposer expose only the transport ownership needed by the launcher; serialization, acquisition and rollback stay together.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The real manifest is written through native filesystem APIs without environment-size truncation or a substituted payload; cleanup failure is reported rather than disguised as successful removal.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state POSIX permissions, Windows ACL limits, retry and forced-termination limits with separated acknowledgment tags following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Scratch allocation excludes the selected logical and physical consumer roots or the fallback invocation directory. Exclusive creation is portable, and Windows access follows inherited ACLs.
 * @evidence contracts/performance.md#efficient-algorithms JSON serialization traverses supplied properties and can invoke caller conversion before native writing, so work is not bounded only by output bytes. Canonical parent checks/directory allocation, path construction and cleanup add native costs; one transport file uses no extra per-plugin filesystem artifact.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each invocation owns a separate consumable file, so sharing a prior transport would violate lifetime and child consumption even if JSON matched.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources One directory and file are owned by the returned disposer; acquisition rollback preserves both errors when removal also fails, and successful disposal marks completion only after removal so a failed cleanup remains retryable.
 */
function materializeLSPPluginManifest(manifest, project = process.cwd()) {
    const directory = (0, createProjectTempDirectory_1.createProjectTempDirectory)("ttsc-lsp-", typeof project === "string" ? project : project.logicalProjectRoot, typeof project === "string" ? undefined : (0, projectConsumerRoots_1.projectConsumerRoots)(project));
    const location = node_path_1.default.join(directory, "plugins.json");
    try {
        node_fs_1.default.writeFileSync(location, JSON.stringify(manifest), {
            encoding: "utf8",
            flag: "wx",
            mode: 0o600,
        });
    }
    catch (error) {
        try {
            node_fs_1.default.rmSync(directory, { force: true, recursive: true });
        }
        catch (cleanupError) {
            throw new AggregateError([error, cleanupError], "ttscserver: manifest creation and cleanup failed");
        }
        throw error;
    }
    let disposed = false;
    return {
        dispose() {
            if (disposed)
                return;
            node_fs_1.default.rmSync(directory, { force: true, recursive: true });
            disposed = true;
        },
        path: location,
    };
}
//# sourceMappingURL=materializeLSPPluginManifest.js.map