"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTtscserverBinary = resolveTtscserverBinary;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const SidecarEnvironment_1 = require("../../compiler/internal/sharedHost/SidecarEnvironment");
/**
 * Resolve the platform-specific ttscserver binary path. Looks first at the
 * TTSCSERVER_BINARY environment override when absolute, then at the shipped
 * per-platform npm package (`@ttsc/<platform>-<arch>/bin/ttscserver`), then at
 * the local-build fallback under this package's `native/` directory.
 *
 * A relative override is ignored. Selected overrides are not checked for file
 * existence or executability here; the server launcher owns actual startup.
 * Native package-root realpath failures can propagate during local lookup.
 * Mirrors `resolveBinary` for the ttsc helper so editors that install ttsc via
 * pnpm see the LSP host alongside the existing helper.
 *
 * @evidence contracts/common.md#principled-implementation An absolute caller override precedes the host platform/architecture package and then the real package-relative development binary, preserving deployment precedence.
 * @evidence contracts/common.md#clear-and-simple-design Executable discovery returns a path or absence; helpers isolate package-root resolution and the local-build candidate without starting the server.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The local fallback addresses an actual source-checkout layout, and .exe is a native executable naming distinction rather than a consumer exception.
 * @evidence contracts/common.md#meaningful-documentation Native prose states search order, override requirements and local-development fallback; absence remains explicit in the return type.
 * @evidence contracts/portability.md#os-neutral-implementation Node's host platform/architecture select the shipped executable; shared environment lookup follows Windows name aliases while POSIX names stay exact. Native path/realpath operations anchor local lookup without inferring filesystem case policy from an OS name.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources This locator retains no history or child/observer handle; returned path ownership transfers to the caller. Node module-resolution state belongs to the module loader.
 * @evidence contracts/performance.md#efficient-algorithms Ordered lookup reads environment names, resolves a platform package and otherwise performs native realpath/existence lookup for a local candidate. Windows environment key scan, path/module ancestry and text/native lookup costs are delegated and uncapped here; no descendant corpus is enumerated.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Current environment/module/native lookup selects one path; this locator establishes no persistent availability proof or cross-call result coordinator.
 */
function resolveTtscserverBinary(opts = {}) {
    const env = opts.env ?? process.env;
    const explicit = SidecarEnvironment_1.SidecarEnvironment.read(env, "TTSCSERVER_BINARY");
    if (explicit && node_path_1.default.isAbsolute(explicit)) {
        return explicit;
    }
    try {
        return require.resolve(`@ttsc/${process.platform}-${process.arch}/bin/${process.platform === "win32" ? "ttscserver.exe" : "ttscserver"}`);
    }
    catch {
        /* fall through to local lookup */
    }
    const local = defaultLocalBinaryPath();
    if (local)
        return local;
    return null;
}
function defaultLocalBinaryPath() {
    const root = packageRootDir();
    const candidate = node_path_1.default.resolve(root, "..", "native", process.platform === "win32" ? "ttscserver.exe" : "ttscserver");
    return node_fs_1.default.existsSync(candidate) ? candidate : null;
}
function packageRootDir() {
    const moduleDir = node_path_1.default.resolve(__dirname, "..", "..");
    // Prefer the faster native variant; fall back to the JS implementation on
    // platforms (or environments) where `realpathSync.native` is unavailable.
    return node_fs_1.default.realpathSync.native?.(moduleDir) ?? node_fs_1.default.realpathSync(moduleDir);
}
//# sourceMappingURL=resolveTtscserverBinary.js.map