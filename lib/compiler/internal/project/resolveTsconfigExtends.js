"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTsconfigExtends = resolveTsconfigExtends;
const node_fs_1 = __importDefault(require("node:fs"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const readJsonFile_1 = require("./readJsonFile");
const resolveNativePackagePath_1 = require("./resolveNativePackagePath");
const resolvePhysicalProjectPath_1 = require("./resolvePhysicalProjectPath");
const tsconfigExtendsFileCandidates_1 = require("./tsconfigExtendsFileCandidates");
/**
 * Resolve one `extends` specifier using ttsc's shared file-candidate rule and
 * Node package resolution from the declaring config.
 *
 * - A specifier naming a file (host-absolute, `./`, or `../`, after `\` is folded
 *   into `/`) resolves to the first candidate that is a regular file
 *   (`tsconfigExtendsFileCandidates`), under the spelling it was reached by.
 * - Any other specifier is resolved like a module from the declaring config: a
 *   bare package root selects its preset through `package.json#tsconfig`, then
 *   Node's resolver is asked for the specifier and for the specifier with
 *   `.json` appended. Selected module paths use realpath when it succeeds and
 *   retain the selected spelling when it fails. A known non-UTF-8 physical path
 *   is rejected before reading. On POSIX a lexical Node resolution can detect a
 *   discarded alias while the caller's selected result remains authoritative.
 *   Node's resolver does not reproduce every TypeScript-Go module condition or
 *   expose its full search topology; observers therefore cannot certify
 *   module-chain freshness.
 *
 * The one rule both of the workspace's config readers use: ttsc's project
 * reader canonicalizes the answer before it reads the chain further, and
 * `@ttsc/unplugin` keeps the spelling, since TypeScript anchors a relatively
 * extended config at the path it was reached by.
 *
 * @param tsconfig The declaring config, as the reader named it.
 * @param specifier The `extends` value as written.
 * @param onInput Optional observer of lexical file candidates and selected
 *   module/manifest paths. Module search topology is not completely observed.
 * @returns The extended config's path.
 * @throws When the specifier names nothing, or a preset's `package.json` does
 *   not parse, naming what failed in ttsc's voice.
 * @evidence contracts/common.md#principled-implementation File inheritance uses exact/.json candidates within the shared host-native classification; bare preset manifests and Node's module resolver supply package selection without claiming universal compiler module-condition parity or complete observed search topology.
 * @evidence contracts/common.md#clear-and-simple-design One shared config resolver owns file-versus-module selection, with a small manifest-preset helper and an optional input observer rather than a parallel package resolver.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The .json fallback and manifest tsconfig field address supported compiler differences; selected malformed manifests are errors rather than swallowed faults or fixture-specific paths.
 * @evidence contracts/common.md#meaningful-documentation Native JSDoc distinguishes lexical file spelling, physical module identity, preset selection and observation limits; param and acknowledgment spacing follows the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native createRequire owns package resolution from the declaring config. A POSIX worker with Node's preserve-symlinks option can witness a lossy result without selecting a different package or overriding live local hooks.
 * @evidence contracts/performance.md#efficient-algorithms File selection performs at most two native stats plus path text construction. Package branches can resolve a manifest and entrypoint, parse manifest bytes and qualify native paths. POSIX shares one lazy worker and asks it once per attempted package resolution. Node owns search costs.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This resolver owns no result cache; Node's internal module-resolution cache is outside its control and therefore cannot justify an owning freshness proof.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources All paths, require objects and parsed manifest data belong to this invocation; no cache registry or process handle is acquired here.
 */
function resolveTsconfigExtends(tsconfig, specifier, onInput) {
    const files = (0, tsconfigExtendsFileCandidates_1.tsconfigExtendsFileCandidates)(tsconfig, specifier);
    if (files !== undefined) {
        for (const candidate of files) {
            onInput?.(candidate);
            if (isFile(candidate))
                return candidate;
        }
        throw new Error(`ttsc: extended tsconfig not found: ${files[0]}`);
    }
    const normalized = specifier.replaceAll("\\", "/");
    const resolver = (0, node_module_1.createRequire)(tsconfig);
    // A bare package root selects its preset through `package.json#tsconfig`,
    // matching TypeScript's config resolution. Presets shipped this way often
    // have no JavaScript/JSON entrypoint at all, so Node's entrypoint resolver
    // and the `<specifier>.json` fallback below both miss them.
    const viaManifest = resolvePackageManifestTsconfig(resolver, tsconfig, normalized, onInput);
    if (viaManifest !== undefined) {
        for (const candidate of viaManifest.endsWith(".json")
            ? [viaManifest]
            : [viaManifest, `${viaManifest}.json`]) {
            onInput?.(candidate);
            if (isFile(candidate))
                return (0, resolvePhysicalProjectPath_1.resolvePhysicalProjectPath)(candidate, "extended config");
        }
        throw new Error(`ttsc: extended tsconfig not found: ${viaManifest}`);
    }
    let selected;
    try {
        selected = (0, resolveNativePackagePath_1.resolveNativePackagePath)(resolver, tsconfig, normalized, "extended config");
    }
    catch (error) {
        if (unrepresentable(error))
            throw error;
        selected = (0, resolveNativePackagePath_1.resolveNativePackagePath)(resolver, tsconfig, `${normalized}.json`, "extended config");
    }
    onInput?.(selected);
    return (0, resolvePhysicalProjectPath_1.resolvePhysicalProjectPath)(selected, "extended config");
}
/**
 * When `specifier` names a bare package root, resolve the config file its
 * `package.json#tsconfig` field selects (anchored at the package directory).
 * Returns `undefined` when the specifier is a subpath, the manifest cannot be
 * resolved at all, or it declares no `tsconfig` field, so the caller falls back
 * to Node entrypoint resolution. A manifest that resolves but does not parse
 * throws, naming the file.
 */
function resolvePackageManifestTsconfig(resolver, tsconfig, specifier, onInput) {
    if (!isBarePackageRoot(specifier)) {
        return undefined;
    }
    let manifestPath;
    try {
        manifestPath = (0, resolveNativePackagePath_1.resolveNativePackagePath)(resolver, tsconfig, `${specifier}/package.json`, "extended config");
    }
    catch (error) {
        if (unrepresentable(error))
            throw error;
        // Node parses a package's manifest while resolving into it, so a malformed
        // preset manifest fails here rather than at the read below. Swallowing it
        // would turn a broken manifest into a confusing downstream
        // "Cannot find module 'example-preset.json'" from the `extends` fallback,
        // which names a file that was never the problem. Node's own message names
        // the real one, so report it in ttsc's voice instead of continuing.
        if (error?.code ===
            "ERR_INVALID_PACKAGE_CONFIG") {
            throw new Error(`ttsc: failed to parse the package manifest of ${JSON.stringify(specifier)}: ${error instanceof Error ? error.message : String(error)}`);
        }
        return undefined;
    }
    // A manifest that exists but does not parse is a real configuration error:
    // falling back to Node entrypoint resolution would tell the user nothing
    // about the file that actually broke. A manifest that parses to something
    // other than an object carries no `tsconfig` field to read, so it falls back
    // rather than throwing on a property access.
    onInput?.(manifestPath);
    const manifest = (0, readJsonFile_1.readJsonFile)(manifestPath);
    const field = typeof manifest === "object" && manifest !== null
        ? manifest.tsconfig
        : undefined;
    if (typeof field !== "string" || field.length === 0) {
        return undefined;
    }
    return node_path_1.default.resolve(node_path_1.default.dirname(manifestPath), field.replaceAll("\\", "/"));
}
/**
 * Return true when `specifier` is a bare package root (no subpath): a plain
 * package name (`preset`) or a scoped name (`@scope/preset`). Subpaths such as
 * `@scope/preset/base.json` resolve directly and keep their current meaning.
 */
function isBarePackageRoot(specifier) {
    if (specifier.startsWith("@")) {
        return specifier.split("/").length === 2;
    }
    return !specifier.includes("/");
}
function unrepresentable(error) {
    return (error?.code ===
        "TTSC_UNREPRESENTABLE_PROJECT_PATH");
}
/** Whether a path is a regular file; any failure to stat counts as not. */
function isFile(location) {
    try {
        return node_fs_1.default.statSync(location).isFile();
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=resolveTsconfigExtends.js.map