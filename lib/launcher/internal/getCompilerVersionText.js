"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCompilerVersionText = getCompilerVersionText;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const outputText_1 = require("../../compiler/internal/outputText");
const resolveTsgo_1 = require("../../compiler/internal/resolveTsgo");
const SidecarEnvironment_1 = require("../../compiler/internal/sharedHost/SidecarEnvironment");
const spawnNative_1 = require("../../compiler/internal/spawnNative");
const ConfigJsonText_1 = require("../../internal/ConfigJsonText");
/**
 * Format the CLI version banner from the wrapper package and resolved tsc. A
 * failed native version request throws; unreadable wrapper metadata uses
 * 0.0.0.
 *
 * @evidence contracts/common.md#principled-implementation The selected compiler's version command supplies reported banner text, not a content or ABI identity certificate, while package-local metadata supplies wrapper identity with a documented fallback.
 * @evidence contracts/common.md#clear-and-simple-design Native invocation and wrapper metadata reading have separate failure policies; the private reader owns only the package-relative lookup.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The fallback is an explicit unknown wrapper version, not a fabricated compiler version or a suppressed failed native command.
 * @evidence contracts/common.md#meaningful-documentation Native prose documents the distinct native-command failure and metadata fallback, and the helper explains the compiled-layout anchor.
 * @evidence contracts/portability.md#os-neutral-implementation resolveTsgo and spawnNative own executable selection and invocation; shared environment merging preserves Windows alias identity and caller precedence while POSIX names remain exact. Node paths anchor package metadata without a shell or filesystem case folding.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Delegated synchronous spawn/capture owns process/output-file lifetime and cleanup attempts, without a descendant-join or certified native release guarantee here. Captured output and package metadata are call-local; returned banner text belongs to the caller and this helper stores no history.
 * @evidence contracts/performance.md#efficient-algorithms Compiler selection, environment merging and delegated spawn/capture/recovery add native lookup, argv/environment and process costs. Full output decoding/trim/formatting and package JSON reading/parsing scale with their bytes; no local timeout or output-byte cap bounds them.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This helper queries the current selected compiler and package metadata each call rather than retaining its banner; delegated runtime capability/cache policies are owned by their helpers.
 */
function getCompilerVersionText(options = {}) {
    const env = SidecarEnvironment_1.SidecarEnvironment.merge(process.env, options.env);
    const tsgo = (0, resolveTsgo_1.resolveTsgo)({ ...options, env });
    const res = (0, spawnNative_1.spawnNative)(tsgo.binary, ["--version"], {
        cwd: options.cwd,
        env,
    });
    if (res.error || res.status !== 0) {
        throw new Error("ttsc.version: failed: " + ((0, outputText_1.outputText)(res.stderr) || res.error?.message));
    }
    return `ttsc ${readOwnPackageVersion()} (${(0, outputText_1.outputText)(res.stdout).trim()})`;
}
/**
 * Read the `version` field from the `ttsc` package.json that sits three
 * directories above the compiled launcher output (`lib/launcher/internal/`).
 * Returns `"0.0.0"` on any I/O or parse failure so the banner is always safe to
 * display.
 */
function readOwnPackageVersion() {
    try {
        const file = node_path_1.default.resolve(__dirname, "..", "..", "..", "package.json");
        const pkg = ConfigJsonText_1.ConfigJsonText.parse(node_fs_1.default.readFileSync(file, "utf8"));
        return typeof pkg?.version === "string" ? pkg.version : "0.0.0";
    }
    catch {
        return "0.0.0";
    }
}
//# sourceMappingURL=getCompilerVersionText.js.map