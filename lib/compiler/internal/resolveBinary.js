"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBinary = resolveBinary;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const SidecarEnvironment_1 = require("./sharedHost/SidecarEnvironment");
/**
 * Resolve the ttsc helper binary path, or null when unavailable.
 *
 * Resolution order:
 *
 * 1. `TTSC_BINARY` env var — must be an absolute path when set.
 * 2. The per-platform npm package `@ttsc/<platform>-<arch>/bin/ttsc[.exe]`.
 * 3. `native/ttsc-native[.exe]` inside this package (local Go build layout).
 *
 * A relative TTSC_BINARY is ignored; an absolute override is returned without a
 * filesystem probe so the spawn operation owns its executable error.
 * Platform-package lookup failures fall through to the local candidate. Local
 * source/lib realpath errors can propagate instead of returning null, and a
 * selected existing path is not an executable or ABI compatibility check.
 *
 * @evidence contracts/common.md#principled-implementation Explicit absolute authority precedes Node's platform-package resolution and then the package-local Go build output, matching the helper binary ownership exported through ttsc/binary.
 * @evidence contracts/common.md#clear-and-simple-design A single resolver owns precedence for compiler and external helper consumers; the local-path helper separates source/lib layout from installed platform-package lookup.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Platform package names and executable suffixes follow the published package contract; the resolver uses supported require.resolve without replacing foreign resolution methods.
 * @evidence contracts/common.md#meaningful-documentation Ordered resolution and override behavior are documented separately; the corrected development path matches go:build, following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Platform and architecture select the native package and executable suffix; native path APIs establish the development path, and override lookup follows Windows environment-name identity even in a caller's ordinary object.
 * @evidence contracts/performance.md#efficient-algorithms Precedence has a fixed branch count, but Windows environment-name lookup scans key bytes, native path normalization processes text, Node package lookup has delegated search costs, and local fallback realpaths the source/lib root before checking candidate existence. No compiler executes merely to select this path.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Environment overrides and development binaries may change between calls; the resolver owns no invalidation protocol beyond Node's own module resolver and introduces no stale path cache.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Resolution owns no persistent map, descriptor or task and returns only the selected path spelling.
 */
function resolveBinary(opts = {}) {
    const env = opts.env ?? process.env;
    const explicit = SidecarEnvironment_1.SidecarEnvironment.read(env, "TTSC_BINARY");
    if (explicit && node_path_1.default.isAbsolute(explicit)) {
        return explicit;
    }
    try {
        return require.resolve(`@ttsc/${process.platform}-${process.arch}/bin/${process.platform === "win32" ? "ttsc.exe" : "ttsc"}`);
    }
    catch {
        /* fall through */
    }
    const local = defaultLocalBinaryPath();
    if (local)
        return local;
    return null;
}
/** Return the package-local Go build output, or null when it does not exist. */
function defaultLocalBinaryPath() {
    const root = packageRootDir();
    const candidate = node_path_1.default.resolve(root, "..", "native", process.platform === "win32" ? "ttsc-native.exe" : "ttsc-native");
    return node_fs_1.default.existsSync(candidate) ? candidate : null;
}
/**
 * Return the physical src or lib directory above this compiler module. The
 * local build output is in the sibling native directory of that tree.
 */
function packageRootDir() {
    const moduleDir = node_path_1.default.resolve(__dirname, "..", "..");
    return node_fs_1.default.realpathSync.native?.(moduleDir) ?? node_fs_1.default.realpathSync(moduleDir);
}
//# sourceMappingURL=resolveBinary.js.map