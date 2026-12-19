"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PnpmWorkspace = void 0;
const node_path_1 = __importDefault(require("node:path"));
/**
 * The packaged pnpm membership entry used by ttsx and native lint.
 *
 * @evidence contracts/common.md#principled-implementation Both consumers load one packaged entry for workspace manifest parsing and physical member discovery.
 * @evidence contracts/common.md#clear-and-simple-design This binding supplies the type and installed path of the CommonJS entry that can also run in the native host's Node child.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Package-relative lookup does not select whichever consumer dependency is visible from the working directory.
 * @evidence contracts/common.md#meaningful-documentation Native prose names both consumers and their common authority.
 * @evidence contracts/portability.md#os-neutral-implementation Node resolves the package-relative path using native semantics.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The required entry owns discovery. The binding only initializes once.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Node caches module initialization. The binding caches no workspace observations.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The module stores a path and required functions, without a native handle or workspace result.
 */
var PnpmWorkspace;
(function (PnpmWorkspace) {
    var _a;
    PnpmWorkspace.helperPath = node_path_1.default.join(__dirname, "../../internal/pnpm-workspace.cjs");
    _a = require(PnpmWorkspace.helperPath), PnpmWorkspace.discoveryInputs = _a.discoveryInputs, PnpmWorkspace.discoverPackages = _a.discoverPackages, PnpmWorkspace.hasInstalledAncestor = _a.hasInstalledAncestor, PnpmWorkspace.isInstalledDirectory = _a.isInstalledDirectory, PnpmWorkspace.manifestNames = _a.manifestNames, PnpmWorkspace.packageDirectoryObservation = _a.packageDirectoryObservation, PnpmWorkspace.parsePatterns = _a.parsePatterns;
})(PnpmWorkspace || (exports.PnpmWorkspace = PnpmWorkspace = {}));
//# sourceMappingURL=PnpmWorkspace.js.map