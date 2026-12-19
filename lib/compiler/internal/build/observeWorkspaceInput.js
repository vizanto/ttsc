"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.observeWorkspaceInput = observeWorkspaceInput;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const PnpmWorkspace_1 = require("../../../internal/PnpmWorkspace");
/**
 * Take one workspace input observation of the same kind as `expected`.
 *
 * @evidence contracts/common.md#principled-implementation Each kind is re-taken by the operation the native host used for it.
 * @evidence contracts/common.md#clear-and-simple-design The change test and the launcher's own publications share this observer.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing and unreadable inputs stay distinct observations rather than equal successes.
 * @evidence contracts/common.md#meaningful-documentation The prose names the kind selection.
 * @evidence contracts/portability.md#os-neutral-implementation Native realpath, stat and file reads keep platform identity.
 * @evidence contracts/performance.md#efficient-algorithms Directory witnesses sort immediate names in UTF-8 order. Other inputs require one native query or one file read.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each call observes the current filesystem.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Returns one string and retains nothing.
 */
function observeWorkspaceInput(file, expected) {
    try {
        if (expected.startsWith("entries:"))
            return PnpmWorkspace_1.PnpmWorkspace.packageDirectoryObservation(file);
        if (expected.startsWith("realpath:"))
            return "realpath:" + node_fs_1.default.realpathSync.native(file);
        if (expected.startsWith("sha256:"))
            return ("sha256:" +
                node_crypto_1.default.createHash("sha256").update(node_fs_1.default.readFileSync(file)).digest("hex"));
        const stat = node_fs_1.default.statSync(file);
        return stat.isDirectory() ? "directory" : stat.isFile() ? "file" : "other";
    }
    catch (error) {
        return error.code === "ENOENT"
            ? "missing"
            : "unavailable";
    }
}
//# sourceMappingURL=observeWorkspaceInput.js.map