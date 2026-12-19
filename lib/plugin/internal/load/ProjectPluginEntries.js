"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectPluginEntries = void 0;
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const PluginPackageResolution_1 = require("./PluginPackageResolution");
const isRelativePluginSpecifier_1 = require("./isRelativePluginSpecifier");
/**
 * The plugin entries a project declares, from its `tsconfig.json` and from the
 * `ttsc` block of its direct dependencies' manifests.
 *
 * Every entry carries the directory its specifier resolves from. Bare packages
 * and explicit invocation lists use pluginConfigDir when supplied, otherwise
 * the selected config directory. Configured relative entries retain their
 * declaring directory; automatic relative markers use their package directory.
 *
 * @evidence contracts/common.md#principled-implementation Explicit entries replace discovery; otherwise inherited relative transforms retain their declaring base while bare packages resolve from the consumer, followed by distinct direct-dependency markers.
 * @evidence contracts/common.md#clear-and-simple-design Entry extraction owns ordering/provenance and delegates physical package resolution; descriptor execution/building remain outside discovery.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Deduplication compares resolved selection strings plus bare specifier names, avoiding consumer-name exceptions. Best-effort realpath can retain lexical spelling; the index does not certify every physical alias as equivalent.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc explains declaring-config versus consumer bases and explicit/discovered order; helper comments explain marker validation and deduplication, with tag separation following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Shared relative-specifier classification accepts both native separator spellings; native dirname and shared resolution preserve actual package roots instead of assuming inherited configs own node_modules.
 * @evidence contracts/performance.md#efficient-algorithms Configured mapping and a separate transform-index pass precede automatic discovery. Indexed duplicate checks avoid configured-by-automatic cross products, but field/name/path bytes, native nearest-manifest and package resolution, JSON marker parsing and output copying remain delegated costs; index cardinality alone is not a work ceiling.
 * @evidence contracts/performance.md#reuse-equivalent-work Invocation-local raw/resolved selection Sets share duplicate membership across automatic entries, not a frozen physical-identity proof or cached package lookup. Current package reads are not retained across calls; persistent validated answers belong to descriptor/capability caches.
 *
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Discovery collections and returned entries are call-owned; no retained resource or cross-call population is acquired.
 */
var ProjectPluginEntries;
(function (ProjectPluginEntries) {
    /**
     * Select the consumer directory for plugin packages and factory contexts.
     *
     * Generated configs supply their original directory through pluginConfigDir.
     * The compiler's source root can include sibling packages and does not choose
     * the consumer's dependencies.
     *
     * @evidence contracts/common.md#principled-implementation The selected config owns the consumer dependency lookup; an explicit pluginConfigDir restores that authority for generated wrappers independently of the compiler source root.
     * @evidence contracts/common.md#clear-and-simple-design One path selection is shared by entry discovery, presence, host-input observation and factory contexts.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Caller-declared wrapper provenance and the selected config determine the directory without package names or fixture paths.
     * @evidence contracts/common.md#meaningful-documentation The comment explains the consumer anchor and why sibling-source roots cannot replace it.
     * @evidence contracts/portability.md#os-neutral-implementation Native dirname and resolve preserve config path identity and resolve explicit relative origins from the recorded invocation cwd.
     * @evidence contracts/performance.md#efficient-algorithms Selection performs native path operations proportional to path text without filesystem traversal.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This path selection owns no reusable observation or cross-call cache.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources It returns a string and acquires no resource or retained population.
     */
    function resolvePluginBaseDir(project, pluginConfigDir) {
        return pluginConfigDir === undefined || pluginConfigDir === ""
            ? node_path_1.default.dirname(project.path)
            : node_path_1.default.resolve(project.identity.invocationCwd, pluginConfigDir);
    }
    ProjectPluginEntries.resolvePluginBaseDir = resolvePluginBaseDir;
    /**
     * The project's plugin entries in declaration order: `entries` when a caller
     * passed an explicit list, otherwise the tsconfig's `compilerOptions.plugins`
     * followed by the plugins its direct dependencies publish automatically.
     *
     * @evidence contracts/common.md#principled-implementation Explicit array selection bypasses automatic discovery; inherited relative entries use their declaring directories, while bare entries and automatic dependency lookup use the consuming project's package authority.
     * @evidence contracts/common.md#clear-and-simple-design One ordered entry operation delegates package lookup and contains the invocation's deduplication state, leaving descriptor evaluation to the loader.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Actual supported config provenance determines bases, and automatic markers are validated rather than silently repaired into guessed plugin configurations.
     * @evidence contracts/common.md#meaningful-documentation Native JSDoc states explicit versus discovered ordering; private code comments explain inherited-base choice and invalid-marker diagnostics, with separate tags following the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Shared relative detection and native dirname/shared resolver preserve OS-neutral consumer/declarer bases, including Windows relative config spelling.
     * @evidence contracts/performance.md#efficient-algorithms Explicit lists map directly; otherwise configured entries are mapped before a separate index pass. Automatic discovery includes native manifest/ancestor queries, dependency-name enumeration, selected target resolution and marker record copies. Set membership avoids duplicate cross products, while full name/path/manifest bytes and native query work remain part of cost.
     * @evidence contracts/performance.md#reuse-equivalent-work Invocation-local transform identity indexes are reused across every automatic entry, and optional load-local bracketed discovery readings from collectProjectHostInputs avoid re-resolving every direct dependency's package.json within the same load. Nothing is retained across calls.
     *
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The output and Set indexes are invocation-owned and acquire no persistent resource or collection.
     */
    function resolvePluginEntries(project, entries, pluginConfigDir, discovery) {
        const consumerDir = resolvePluginBaseDir(project, pluginConfigDir);
        if (entries !== undefined) {
            return entries.map((config) => ({
                baseDir: consumerDir,
                config,
            }));
        }
        const configured = project.compilerOptions.plugins.map((config, index) => {
            // A bare package specifier resolves from the consumer's dependencies,
            // not from the tsconfig that declared
            // it: an `extends`ed base config (a shared `tests/config/tsconfig.json`)
            // declares the plugin, but the package is installed under the consuming
            // project. Only a relative specifier ("./plugin") is meaningful relative to
            // the declaring config's directory. Mirrors discoverPackagePluginEntries.
            const declaringDir = project.pluginBaseDirs[index];
            const baseDir = typeof config.transform === "string" &&
                (0, isRelativePluginSpecifier_1.isRelativePluginSpecifier)(config.transform) &&
                declaringDir !== undefined
                ? declaringDir
                : consumerDir;
            return { baseDir, config };
        });
        return [
            ...configured,
            ...discoverPackagePluginEntries(consumerDir, configured, discovery),
        ];
    }
    ProjectPluginEntries.resolvePluginEntries = resolvePluginEntries;
    function discoverPackagePluginEntries(consumerDir, configured, discovery) {
        const projectPackageJson = discovery !== undefined &&
            Object.prototype.hasOwnProperty.call(discovery, "projectPackageJson")
            ? discovery.projectPackageJson
            : PluginPackageResolution_1.PluginPackageResolution.findNearestPackageJson(consumerDir);
        if (projectPackageJson === undefined) {
            return [];
        }
        const projectPackageRoot = node_path_1.default.dirname(projectPackageJson);
        const projectManifest = discovery !== undefined &&
            Object.prototype.hasOwnProperty.call(discovery, "projectManifest")
            ? discovery.projectManifest
            : PluginPackageResolution_1.PluginPackageResolution.readPackageManifest(projectPackageJson);
        if (projectManifest === undefined) {
            return [];
        }
        let projectRequire;
        const resolveDependency = discovery?.resolveDependencyPackageJson ??
            ((name, projectRoot) => PluginPackageResolution_1.PluginPackageResolution.resolveDependencyPackageJson(name, projectRoot, (projectRequire ??= (0, node_module_1.createRequire)(node_path_1.default.join(projectRoot, "package.json")))));
        const configuredTransforms = createConfiguredTransformSet(configured);
        const out = [];
        for (const name of PluginPackageResolution_1.PluginPackageResolution.directDependencyNames(projectManifest)) {
            const packageJson = discovery?.dependencyManifests !== undefined &&
                discovery.dependencyManifests.has(name)
                ? discovery.dependencyManifests.get(name)
                : resolveDependency(name, projectPackageRoot);
            if (packageJson === undefined) {
                continue;
            }
            const manifest = PluginPackageResolution_1.PluginPackageResolution.readPackageManifest(packageJson);
            const config = readPackagePluginConfig(name, manifest);
            if (config === undefined || config.enabled === false) {
                continue;
            }
            const packageRoot = node_path_1.default.dirname(packageJson);
            const transform = config.transform;
            if (typeof transform !== "string") {
                continue;
            }
            const baseDir = (0, isRelativePluginSpecifier_1.isRelativePluginSpecifier)(transform)
                ? packageRoot
                : projectPackageRoot;
            const resolved = PluginPackageResolution_1.PluginPackageResolution.resolvePluginRequest(transform, baseDir);
            if (hasConfiguredTransform(configuredTransforms, transform, resolved)) {
                continue;
            }
            out.push({
                baseDir,
                config,
            });
            addConfiguredTransform(configuredTransforms, transform, resolved);
        }
        return out;
    }
    function createConfiguredTransformSet(entries) {
        const raw = new Set();
        const resolved = new Set();
        for (const entry of entries) {
            const transform = entry.config.transform;
            if (typeof transform !== "string" || transform.length === 0) {
                continue;
            }
            if (!(0, isRelativePluginSpecifier_1.isRelativePluginSpecifier)(transform)) {
                raw.add(transform);
            }
            try {
                resolved.add(PluginPackageResolution_1.PluginPackageResolution.resolvePluginRequest(transform, entry.baseDir));
            }
            catch {
                // Keep the normal plugin loading error path for invalid explicit entries.
            }
        }
        return { raw, resolved };
    }
    function hasConfiguredTransform(configuredTransforms, transform, resolved) {
        return (configuredTransforms.resolved.has(resolved) ||
            (!(0, isRelativePluginSpecifier_1.isRelativePluginSpecifier)(transform) &&
                configuredTransforms.raw.has(transform)));
    }
    function addConfiguredTransform(configuredTransforms, transform, resolved) {
        if (!(0, isRelativePluginSpecifier_1.isRelativePluginSpecifier)(transform)) {
            configuredTransforms.raw.add(transform);
        }
        configuredTransforms.resolved.add(resolved);
    }
    function readPackagePluginConfig(packageName, manifest) {
        const ttsc = manifest?.ttsc;
        if (!PluginPackageResolution_1.PluginPackageResolution.isRecord(ttsc) || !("plugin" in ttsc)) {
            return undefined;
        }
        const plugin = ttsc.plugin;
        if (!PluginPackageResolution_1.PluginPackageResolution.isRecord(plugin) || Array.isArray(plugin)) {
            throw new Error(`ttsc: package ${JSON.stringify(packageName)} declares invalid "ttsc.plugin"; expected an object`);
        }
        if (typeof plugin.transform !== "string" || plugin.transform.length === 0) {
            throw new Error(`ttsc: package ${JSON.stringify(packageName)} declares invalid "ttsc.plugin.transform"; expected a non-empty string`);
        }
        return { ...plugin };
    }
})(ProjectPluginEntries || (exports.ProjectPluginEntries = ProjectPluginEntries = {}));
//# sourceMappingURL=ProjectPluginEntries.js.map