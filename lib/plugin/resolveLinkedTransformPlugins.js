"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveLinkedTransformPlugins = resolveLinkedTransformPlugins;
const node_path_1 = __importDefault(require("node:path"));
const NativePluginArguments_1 = require("../compiler/internal/build/NativePluginArguments");
const resolveBinary_1 = require("../compiler/internal/resolveBinary");
const SidecarEnvironment_1 = require("../compiler/internal/sharedHost/SidecarEnvironment");
const inheritedSidecarEnv_1 = require("../compiler/internal/sharedHost/inheritedSidecarEnv");
const linkedTransformPlugins_1 = require("../compiler/internal/sharedHost/linkedTransformPlugins");
const loadProjectPlugins_1 = require("./internal/load/loadProjectPlugins");
/**
 * Resolve a project's configured linked transform plugins and return the
 * serialized JSON manifest that ttsc's transform path passes to a native host
 * via `TTSC_LINKED_PLUGINS_JSON`.
 *
 * Returns an empty string when the project configures no linked transform
 * plugins.
 */
function resolveLinkedTransformPlugins(options = {}) {
    const cwd = node_path_1.default.resolve(options.cwd ?? process.cwd());
    const loaded = (0, loadProjectPlugins_1.loadProjectPlugins)({
        binary: (0, resolveBinary_1.resolveBinary)({
            env: SidecarEnvironment_1.SidecarEnvironment.merge(process.env, options.env),
        }) ?? "",
        cacheDir: options.cacheDir ??
            SidecarEnvironment_1.SidecarEnvironment.read(options.env, "TTSC_CACHE_DIR"),
        cwd,
        entries: options.plugins,
        env: (0, inheritedSidecarEnv_1.inheritedSidecarEnv)(options.env, undefined),
        pluginConfigDir: options.pluginConfigDir,
        projectRoot: options.projectRoot,
        tsconfig: options.tsconfig,
    });
    const linked = (0, linkedTransformPlugins_1.linkedTransformPlugins)(loaded.nativePlugins);
    if (linked.length === 0)
        return "";
    return NativePluginArguments_1.NativePluginArguments.serializeNativePlugins(linked);
}
//# sourceMappingURL=resolveLinkedTransformPlugins.js.map