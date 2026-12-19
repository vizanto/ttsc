"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectProjectHostInputs = collectProjectHostInputs;
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const PluginPackageResolution_1 = require("./PluginPackageResolution");
const ProjectPluginEntries_1 = require("./ProjectPluginEntries");
const moduleResolutionBaseSelects_1 = require("./moduleResolutionBaseSelects");
/**
 * Return config ancestry and package-discovery manifest inputs, including
 * missing nearer candidates that could redirect the selected package later.
 * Discovery uses the selected config directory or explicit pluginConfigDir,
 * matching the entry resolver independently of the compiler's source root.
 *
 * @evidence contracts/common.md#principled-implementation Config ancestry, lexical selection and missing config candidates influence selection; automatic discovery additionally observes nearest manifest and dependency search candidates through the selecting root. The project reader separately states whether these config observations are complete.
 * @evidence contracts/common.md#clear-and-simple-design The collector obtains package resolution from its owner and assembles universal loader inputs, leaving source Program dependencies to the native reference graph.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing candidates are real future selection inputs; farther unconsulted roots are not added as compensating guesses, and explicit plugin lists can avoid automatic discovery.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc identifies ancestry and missing discovery candidates; the private helper explains the selected-root stopping condition, with paragraph/tag separation following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native resolve/dirname/join and Node createRequire search paths construct OS-neutral host inputs; package-name slash splitting is package-specifier grammar, not filesystem parsing.
 * @evidence contracts/performance.md#efficient-algorithms Config paths are natively normalized and indexed; discovery additionally walks nearest-manifest ancestors, reads/parses manifest bytes and resolves each direct dependency through Node search roots and physical candidate checks. Candidate generation/query work can repeat before Set deduplication. Final sorting costs depend on unique input count and path-text comparisons; native metadata, path/topology and manifest/name bytes remain part of the cost.
 * @evidence contracts/performance.md#reuse-equivalent-work The operation assembles one shared universal input population for the load; identical candidate paths are retained once by the Set, one project-manifest createRequire instance and its bare-package search-path list are reused across direct dependencies of this call, and an optional caller-owned discovery record captures the resolved project manifest and direct-dependency manifest paths so the same load's entry resolver can reuse those bracketed observations without re-resolving every dependency.
 *
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The Set and returned array belong to this call, with no cross-call retention or acquired open resource.
 */
function collectProjectHostInputs(project, includePluginDiscovery = true, pluginConfigDir, discovered) {
    const inputs = new Set([...project.configPaths, ...(project.configInputs ?? [])].map((file) => node_path_1.default.resolve(file)));
    if (!includePluginDiscovery)
        return [...inputs].sort();
    const { candidates: manifestCandidates, manifest } = PluginPackageResolution_1.PluginPackageResolution.findNearestPackageJsonWithCandidates(ProjectPluginEntries_1.ProjectPluginEntries.resolvePluginBaseDir(project, pluginConfigDir));
    for (const candidate of manifestCandidates)
        inputs.add(candidate);
    if (manifest !== undefined) {
        const projectManifest = PluginPackageResolution_1.PluginPackageResolution.readPackageManifest(manifest);
        const projectRoot = node_path_1.default.dirname(manifest);
        const resolvedManifest = discovered === undefined
            ? undefined
            : PluginPackageResolution_1.PluginPackageResolution.resolveRealPath(manifest);
        const samePhysicalRoot = resolvedManifest !== undefined &&
            node_path_1.default.dirname(resolvedManifest) === projectRoot;
        if (discovered !== undefined) {
            discovered.projectPackageJson = resolvedManifest;
            discovered.projectManifest = projectManifest;
            discovered.projectManifestInput = node_path_1.default.resolve(manifest);
        }
        if (projectManifest !== undefined) {
            const requireFromManifest = (0, node_module_1.createRequire)(manifest);
            let bareSearchPaths;
            const searchPathsFor = (packageName) => {
                if (packageName.startsWith(".") ||
                    packageName.startsWith("#") ||
                    node_path_1.default.isAbsolute(packageName) ||
                    (0, node_module_1.isBuiltin)(packageName)) {
                    return requireFromManifest.resolve.paths(packageName) ?? [];
                }
                bareSearchPaths ??= requireFromManifest.resolve.paths(packageName);
                return bareSearchPaths ?? [];
            };
            for (const dependency of PluginPackageResolution_1.PluginPackageResolution.directDependencyNames(projectManifest)) {
                const dependencyManifest = PluginPackageResolution_1.PluginPackageResolution.resolveDependencyPackageJson(dependency, projectRoot, requireFromManifest);
                // Only record dependency manifests when the lexical project root
                // matches the physical root ProjectPluginEntries resolves from.
                if (samePhysicalRoot) {
                    discovered?.dependencyManifests.set(dependency, dependencyManifest);
                }
                for (const candidate of collectDependencyManifestCandidates(dependency, searchPathsFor(dependency), dependencyManifest)) {
                    inputs.add(candidate);
                }
                if (dependencyManifest !== undefined) {
                    inputs.add(node_path_1.default.resolve(dependencyManifest));
                }
            }
        }
    }
    return [...inputs].sort();
}
/**
 * Record package manifests whose later appearance can redirect discovery: the
 * manifest of each search root's package directory, through the root that
 * selects the manifest discovery read (`moduleResolutionBaseSelects`), or every
 * root when none was found.
 */
function collectDependencyManifestCandidates(packageName, searchPaths, selectedManifest) {
    const out = [];
    for (const searchPath of searchPaths) {
        const packageDirectory = node_path_1.default.join(searchPath, ...packageName.split("/"));
        out.push(node_path_1.default.join(packageDirectory, "package.json"));
        if ((0, moduleResolutionBaseSelects_1.moduleResolutionBaseSelects)(packageDirectory, selectedManifest, []))
            break;
    }
    return out;
}
//# sourceMappingURL=collectProjectHostInputs.js.map