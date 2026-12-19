"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompilerTarget = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const outputText_1 = require("../../../compiler/internal/outputText");
const resolveTsgo_1 = require("../../../compiler/internal/resolveTsgo");
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const spawnNative_1 = require("../../../compiler/internal/spawnNative");
const runtimeExecutableIdentity_1 = require("../../../internal/runtimeExecutableIdentity");
const GoEnvironmentReading_1 = require("./GoEnvironmentReading");
const GoSourceInputs_1 = require("./GoSourceInputs");
const GoToolResolution_1 = require("./GoToolResolution");
const PluginLoadAnswers_1 = require("./PluginLoadAnswers");
const SourcePluginWorkspace_1 = require("./SourcePluginWorkspace");
const resolveGoCompiler_1 = require("./resolveGoCompiler");
/**
 * The compiler target a source build compiles against, chosen from the
 * TypeScript line the project installs.
 *
 * The SDK ships one 7.1 bridge and facade tree. Older versions fail before
 * compilation. A newer line warns once. Unknown versions use the shipped
 * compiler while the launcher handles missing binaries.
 *
 * @evidence contracts/common.md#principled-implementation The target follows the installed compiler's major.minor line, the unit at which the shim API is audited; a prerelease of a line such as 7.1.0-dev belongs to that line. A newer line falls back to the newest audited target rather than to an unaudited commit.
 * @evidence contracts/common.md#clear-and-simple-design One namespace owns line parsing, version reading and the optional batch tag, leaving overlay discovery to SourcePluginWorkspace and builds to buildSourcePlugin.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No project, plugin or fixture name selects a target; only the compiler version does.
 * @evidence contracts/common.md#meaningful-documentation Native prose states the supported lines, the newer-line fallback and the unreadable-version default.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The namespace declaration itself performs no native operation; its members state their own boundaries.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace declaration executes nothing.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The namespace declaration coordinates no work.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The namespace declaration retains nothing.
 */
var CompilerTarget;
(function (CompilerTarget) {
    /** The newest supported line, which a newer installed line falls back to. */
    CompilerTarget.NEWEST = "7.1";
    /**
     * The build tag a build compiles with when the compiler source declared in
     * `TTSC_TSGO_SOURCE` contains an `internal/batch` directory; builds without
     * that package carry none, so a file marked `!ttsc_compiler_batch` is the
     * no-op side.
     */
    CompilerTarget.COMPILER_BATCH_TAG = "ttsc_compiler_batch";
    /**
     * The line a compiler version belongs to, and whether that version is newer
     * than every supported line. A version without a readable major.minor maps to
     * 7.1.
     *
     * @evidence contracts/common.md#principled-implementation Reads the leading major.minor of a semver-shaped version, so a prerelease such as 7.1.0-dev.20261019.1 maps to its own line; versions before 7.1 fail, and any later line is newer than the newest target.
     * @evidence contracts/common.md#clear-and-simple-design One pure mapping serves both the manifest and the custom-binary version source.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unreadable text maps to the shipped 7.1 target instead of being guessed.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the prerelease, newer-line and unreadable cases.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation The mapping reads its argument only.
     * @evidence contracts/performance.md#efficient-algorithms One anchored regular-expression match over the version text.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The pure mapping coordinates no shared work.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The mapping retains nothing.
     */
    function lineOf(version) {
        const match = /^\s*(?:Version\s+)?(\d+)\.(\d+)/.exec(version);
        if (match === null)
            return { line: CompilerTarget.NEWEST, newer: false };
        const major = Number(match[1]);
        const minor = Number(match[2]);
        if (major < 7 || (major === 7 && minor < 1))
            throw new Error(`ttsc requires TypeScript 7.1 or later. Found ${version}.`);
        return { line: CompilerTarget.NEWEST, newer: major > 7 || minor > 1 };
    }
    CompilerTarget.lineOf = lineOf;
    /**
     * The target for a project: the line of the TypeScript compiler it installs,
     * or of `TTSC_TSGO_BINARY` when that names a custom compiler. A version newer
     * than every target selects the newest and warns once per version on stderr.
     *
     * A ttsx run names the compiler it resolved through `TTSC_TSGO_BINARY`, so
     * every plugin load of its program asked that binary for its version again
     * (samchon/ttsc#1852). With a record store the answer is kept under the
     * binary's content identity (`runtimeExecutableIdentity`) for later
     * processes, as runtime probes are (#1723).
     *
     * @param projectRoot Project whose compiler is resolved.
     * @param env Effective environment of the load.
     * @param identities Optional record store of the project's plugin cache.
     * @param additionalProjectRoots Consumer roots excluded from version scratch.
     * @evidence contracts/common.md#principled-implementation resolveTsgo locates the same compiler the project's build runs; its manifest version is used, and a custom binary is asked for --version since it has no manifest. An unresolvable compiler maps to the 7.1 default, leaving the build's own resolution to report it.
     * @evidence contracts/common.md#clear-and-simple-design Version reading stays here and line mapping in lineOf; callers receive only the line.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts The project's real compiler decides the target; no fixture name or path pattern does.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the two version sources and the warning.
     * @evidence contracts/portability.md#os-neutral-implementation resolveTsgo and spawnNative own the native lookup and process launch; the version text is read without shell interpretation.
     * @evidence contracts/performance.md#efficient-algorithms A manifest version costs resolveTsgo's lookup; only a custom binary adds one --version process.
     * @evidence contracts/performance.md#reuse-equivalent-work With a record store, a currently proven executable identity reuses its successful --version answer within and across processes. An unproven identity or failed probe supplies no reusable answer. Installed manifest versions are resolved afresh.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The warned set grows with distinct newer versions for the process lifetime. Version records belong to the disk collector, and synchronous native probes release their process on return.
     */
    function resolve(projectRoot, env, identities, additionalProjectRoots) {
        const version = installedVersion(projectRoot, env, identities, additionalProjectRoots);
        const { line, newer } = lineOf(version);
        if (newer && !warned.has(version)) {
            warned.add(version);
            process.stderr.write(`ttsc: TypeScript ${version} is newer than every compiler target this ttsc supports; ` +
                `using the TypeScript ${line} compiler target.\n`);
        }
        return line;
    }
    CompilerTarget.resolve = resolve;
    /**
     * Add the batch tag only when the declared compiler supplies internal/batch.
     * Merge with the last tags setting from GOFLAGS or the Go environment file.
     *
     * @evidence contracts/common.md#principled-implementation GOFLAGS reaches every go command a build runs, so go list, the package-artifact probe and go build select the same tagged files; an existing -tags list gains the needed tags instead of being replaced, and flags stored by go env -w survive because Go reports them before the variable is set.
     * @evidence contracts/common.md#clear-and-simple-design One environment transform owns the batch build tag instead of threading tags through each Go command.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Other GOFLAGS entries are kept unchanged and in order, the stored value comes from Go itself rather than a handwritten environment-file location, and a build without a batch-hook compiler source returns env unchanged.
     * @evidence contracts/common.md#meaningful-documentation Native prose states when each tag applies, the merge behavior and why the stored value is read.
     * @evidence contracts/portability.md#os-neutral-implementation Go locates and reads its own environment file; resolveGoCompiler, GoToolResolution and GoEnvironmentReading own the native lookup and launch, and node:path/node:fs check whether the declared compiler source contains an internal/batch directory without platform path assumptions.
     * @evidence contracts/performance.md#efficient-algorithms Observes a declared compiler source and scans the GOFLAGS fields once. Tagged builds that inherit stored flags use a qualified Go answer or run up to three probes to establish its SDK and environment file.
     * @evidence contracts/performance.md#reuse-equivalent-work With a record store the stored value is answered across loads while the file `go env -w` writes, the tool and the variables hold; without one it is read afresh.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned environment is a caller-owned copy, and the go env process is synchronous and released on return.
     */
    function buildEnv(env, _line, cwd, identities, additionalProjectRoots) {
        const additions = [];
        if (hasCompilerBatchPackage(env))
            additions.push(CompilerTarget.COMPILER_BATCH_TAG);
        if (additions.length === 0)
            return env;
        const current = SidecarEnvironment_1.SidecarEnvironment.read(env, "GOFLAGS") ||
            storedGoFlags(env, cwd, identities, additionalProjectRoots);
        const flags = parseFlags(current);
        if (flags === undefined)
            return env;
        const setting = flags.tags.at(-1);
        const next = flags.fields.map((field) => field.raw);
        if (setting === undefined)
            next.push(`-tags=${additions.join(",")}`);
        else {
            const missing = additions.filter((tag) => !setting.tags.includes(tag));
            next[setting.index] = renderTags(setting, [...setting.tags, ...missing]);
        }
        const result = SidecarEnvironment_1.SidecarEnvironment.merge(env);
        SidecarEnvironment_1.SidecarEnvironment.write(result, "GOFLAGS", next.join(" "));
        return result;
    }
    CompilerTarget.buildEnv = buildEnv;
    /**
     * GOFLAGS without the injected `ttsc_compiler_batch` tag. Retain a final
     * empty setting when it clears earlier caller tags. Other flags keep their
     * original spellings and order.
     *
     * @evidence contracts/common.md#principled-implementation The batch tag is ttsc's own selection, not the caller's Go environment; the environment digest of a source state omits them so a reader with the caller's environment reproduces the state, while the build key still separates targets and compiler-batch builds through their overlay modules.
     * @evidence contracts/common.md#clear-and-simple-design The inverse of buildEnv's merge lives beside it, so the two cannot disagree on the tags or the -tags syntax.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Only the exact ttsc tags are removed; every other tag and flag is kept.
     * @evidence contracts/common.md#meaningful-documentation Native prose states what is removed and what is kept.
     * @evidenceExclude contracts/portability.md#os-neutral-implementation GOFLAGS is a Go-defined space-separated value; the transform touches no native resource.
     * @evidence contracts/performance.md#efficient-algorithms One pass over the GOFLAGS fields.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The pure transform coordinates no shared work.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The transform retains nothing.
     */
    function withoutTag(flags) {
        if (flags.length === 0)
            return flags;
        const parsed = parseFlags(flags);
        if (parsed === undefined)
            return flags;
        const fields = parsed.fields.map((field) => field.raw);
        let previousTags = false;
        for (const setting of parsed.tags) {
            const tags = setting.tags.filter((tag) => tag !== CompilerTarget.COMPILER_BATCH_TAG);
            fields[setting.index] =
                tags.length !== 0 || previousTags ? renderTags(setting, tags) : "";
            previousTags = tags.length !== 0;
        }
        return fields.filter((field) => field !== "").join(" ");
    }
    CompilerTarget.withoutTag = withoutTag;
    // Match cmd/internal/quoted.Split: only quotes at the start of a field
    // delimit it, and there is no escape syntax. Preserve unrelated raw fields.
    function splitGoFields(text) {
        const token = /[ \t\r\n]*(?:'([^']*)'|"([^"]*)"|([^'" \t\r\n][^ \t\r\n]*))/y;
        const fields = [];
        let end = 0;
        for (let part = token.exec(text); part !== null; part = token.exec(text)) {
            end = token.lastIndex;
            fields.push({
                raw: part[0].replace(/^[ \t\r\n]+/, ""),
                value: (part[1] ?? part[2] ?? part[3]),
            });
        }
        return /[^ \t\r\n]/.test(text.slice(end)) ? undefined : fields;
    }
    function parseFlags(text) {
        const fields = splitGoFields(text);
        if (fields === undefined)
            return undefined;
        const tags = [];
        for (const [index, field] of fields.entries()) {
            const match = /^(-{1,2}tags=)([\s\S]*)$/.exec(field.value);
            if (match === null)
                continue;
            const value = match[2];
            // cmd/go's tagsFlag uses its legacy quoted list for a space or apostrophe.
            const values = /[ ']/.test(value)
                ? splitGoFields(value)?.map((entry) => entry.value)
                : value.split(",").filter((entry) => entry !== "");
            if (values === undefined)
                return undefined;
            tags.push({ index, name: match[1], tags: values });
        }
        return { fields, tags };
    }
    function renderTags(setting, tags) {
        if (tags.every((tag) => tag !== "" && !/[, '\t\r\n]/.test(tag)))
            return setting.name + tags.join(",");
        const hasSingle = tags.some((tag) => tag.includes("'"));
        const hasDouble = tags.some((tag) => tag.includes('"'));
        if (hasSingle && hasDouble) {
            // An unquoted legacy value can contain both delimiters as literal
            // characters. Go build constraints cannot name any of those terms.
            return (setting.name +
                tags.filter((tag) => /^[\p{L}\p{Nd}_.]+$/u.test(tag)).join(","));
        }
        // Preserve legacy values containing commas as single tags.
        const quote = hasSingle ? '"' : "'";
        const inner = hasSingle ? "'" : '"';
        const entries = tags.map((tag) => tag === "" || /^['"]|[ \t\r\n]/.test(tag)
            ? `${inner}${tag}${inner}`
            : tag);
        return `${quote}${setting.name} ${entries.join(" ")}${quote}`;
    }
    /**
     * Whether the compiler source declared in `TTSC_TSGO_SOURCE` contains an
     * `internal/batch` directory providing the compiler's batch-compilation
     * hook.
     */
    function hasCompilerBatchPackage(env) {
        const source = SourcePluginWorkspace_1.SourcePluginWorkspace.compilerSource(env);
        if (source === undefined)
            return false;
        try {
            return node_fs_1.default.statSync(node_path_1.default.join(source, "internal", "batch")).isDirectory();
        }
        catch {
            return false;
        }
    }
    /**
     * The GOFLAGS Go reports from cwd, or empty when Go cannot answer. With a
     * record store a later process takes the answer from the record while what it
     * depended on holds (`GoEnvironmentReading.recorded`).
     */
    function storedGoFlags(env, cwd, identities, additionalProjectRoots) {
        const goBinary = GoToolResolution_1.GoToolResolution.resolveGoToolForBuild((0, resolveGoCompiler_1.resolveGoCompiler)(env).binary, env, cwd);
        const values = GoEnvironmentReading_1.GoEnvironmentReading.recorded(goBinary, cwd, GoSourceInputs_1.GoSourceInputs.goBuildEnv(goBinary, undefined, env), ["GOFLAGS"], undefined, identities, undefined, additionalProjectRoots);
        return typeof values?.GOFLAGS === "string" ? values.GOFLAGS : "";
    }
    /** Answer family of custom compiler versions (`PluginLoadAnswers`). */
    const COMPILER_VERSION = "compiler-version";
    const warned = new Set();
    function installedVersion(projectRoot, env, identities, additionalProjectRoots) {
        let tsgo;
        try {
            tsgo = (0, resolveTsgo_1.resolveTsgo)({ cwd: projectRoot, env });
        }
        catch {
            return "unknown";
        }
        if (tsgo.version !== "custom")
            return tsgo.version;
        const before = identities === undefined
            ? undefined
            : (0, runtimeExecutableIdentity_1.runtimeExecutableIdentity)(tsgo.binary, identities);
        if (before !== undefined) {
            const recorded = PluginLoadAnswers_1.PluginLoadAnswers.read(identities, COMPILER_VERSION, [
                tsgo.binary,
                before,
            ]);
            if (typeof recorded === "string")
                return recorded;
        }
        const result = (0, spawnNative_1.spawnNative)(tsgo.binary, ["--version"], {
            additionalProjectRoots,
            cwd: projectRoot,
            env,
        });
        const answered = result.error === undefined && result.status === 0;
        const version = answered ? (0, outputText_1.outputText)(result.stdout).trim() : "unknown";
        // Recorded only for the bytes that answered: unchanged around the run.
        if (answered &&
            before !== undefined &&
            (0, runtimeExecutableIdentity_1.runtimeExecutableIdentity)(tsgo.binary, identities) === before)
            PluginLoadAnswers_1.PluginLoadAnswers.write(identities, COMPILER_VERSION, [tsgo.binary, before], version);
        return version;
    }
})(CompilerTarget || (exports.CompilerTarget = CompilerTarget = {}));
//# sourceMappingURL=CompilerTarget.js.map