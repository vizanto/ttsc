"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runTtscserver = runTtscserver;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const NativePluginArguments_1 = require("../../../compiler/internal/build/NativePluginArguments");
const outputText_1 = require("../../../compiler/internal/outputText");
const createNativeProjectContextArgs_1 = require("../../../compiler/internal/project/createNativeProjectContextArgs");
const projectConsumerRoots_1 = require("../../../compiler/internal/project/projectConsumerRoots");
const readProjectConfig_1 = require("../../../compiler/internal/project/readProjectConfig");
const resolveBinary_1 = require("../../../compiler/internal/resolveBinary");
const resolveTsgo_1 = require("../../../compiler/internal/resolveTsgo");
const BATCH_ENV_1 = require("../../../compiler/internal/sharedHost/BATCH_ENV");
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const spawnNative_1 = require("../../../compiler/internal/spawnNative");
const E2ETrace_1 = require("../../../internal/E2ETrace");
const resolveNodeBinary_1 = require("../../../internal/resolveNodeBinary");
const loadProjectPlugins_1 = require("../../../plugin/internal/load/loadProjectPlugins");
const resolveTtscserverBinary_1 = require("../resolveTtscserverBinary");
const captureLSPPluginSelectionInputs_1 = require("./captureLSPPluginSelectionInputs");
const fingerprintInitialLSPProjectInputSnapshot_1 = require("./fingerprintInitialLSPProjectInputSnapshot");
const initialLSPProjectInputSnapshotIsCurrent_1 = require("./initialLSPProjectInputSnapshotIsCurrent");
const materializeLSPPluginManifest_1 = require("./materializeLSPPluginManifest");
const needsStdio_1 = require("./needsStdio");
/**
 * Drive the ttscserver native binary from a node launcher. The launcher is
 * deliberately thin: argument parsing, version banners, and help text are owned
 * by the Go binary so future flags only need to change one layer. The JS side
 * performs the Node-owned setup that depends on package resolution:
 *
 * - Resolve the platform binary,
 * - Ask that binary to interpret the complete invocation before project setup,
 * - Resolve the project TypeScript-Go binary for the native wrapper,
 * - Resolve the project config and materialize the private LSP plugin manifest,
 * - Inject the Node/ttsx helper paths used by disk-backed LSP sidecars,
 * - Inject `--stdio` for nonempty non-meta invocations,
 * - Delegate with inherited stdio and convert a reported POSIX signal to an exit
 *   status. Windows termination has no POSIX signal number.
 *
 * @evidence contracts/common.md#principled-implementation The native host's shared parser resolves the complete original invocation before project reads; its effective cwd/config/binary drive preparation while final caller argv remains intact. A discovered project uses repeated selection and current reload-fingerprint checks before manifest handoff; native metadata dispatch skips preparation and failed implicit config reading leaves discovery without a JS plugin manifest. Native refusal and final status or reported signal propagate, without certifying descendant completion.
 * @evidence contracts/common.md#clear-and-simple-design A private native query supplies effective launch options to Node-owned package preparation. No JavaScript flag parser competes with the Go parser; selection confirmation, snapshots and manifest transport remain private responsibilities beneath this synchronous launcher.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Bounded confirmation addresses real startup filesystem drift and fails explicitly when unstable; native process and environment APIs carry the selected plugins without foreign patching or test-specific branches.
 * @evidence contracts/common.md#meaningful-documentation The native description names setup responsibilities and platform-specific termination meaning; private context/member documentation records ownership with paragraph and tag separation following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Shared environment merge/removal resolves Windows variable aliases while POSIX names remain exact; native paths and argv avoid shell quoting, and chmod plus signal status are isolated to their supported native platforms.
 * @evidence contracts/performance.md#efficient-algorithms One native launch query parses argv and returns selected option strings before project startup. Startup allows three confirmation attempts, each containing two plugin loads and project-input captures. Native config/source/environment/runtime observations, delegated builds/queries, manifest/argv/result bytes, fingerprint reads and sorted snapshot serialization contribute work beyond plugin counts. Transport keys deduplicate binary/context-mode queries within one capture; attempt count is not a total time or child-count bound.
 * @evidence contracts/performance.md#reuse-equivalent-work Each capture reuses one project-input snapshot per binary/context mode; plugin loader and binary owners supply validated persistent reuse, while confirmation must observe current selection rather than reuse an unchecked snapshot.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The launcher owns the synchronous native query and final host invocation and, when allocated, its manifest disposer in finally. Query output has no independent byte ceiling; the matching native host returns selected argv strings. Startup helpers own their additional native children/files; selected and confirmation maps coexist during an attempt and serialized records have no input-size ceiling here. Disposal failures remain observable and can prevent status return; abnormal interruption does not guarantee cleanup or descendant settlement.
 */
function runTtscserver(argv = process.argv.slice(2)) {
    const binary = (0, resolveTtscserverBinary_1.resolveTtscserverBinary)();
    if (!binary) {
        process.stderr.write([
            `ttscserver: platform-specific binary not found (@ttsc/${process.platform}-${process.arch}).`,
            `Set TTSCSERVER_BINARY to an absolute path or reinstall ttsc with optional dependencies enabled.`,
        ].join("\n") + "\n");
        return 1;
    }
    ensureExecutable(binary);
    const args = (0, needsStdio_1.needsStdio)(argv) ? ["--stdio", ...argv] : [...argv];
    let execution;
    try {
        const queryArgs = ["--ttsc-resolve-launch", ...args];
        const trace = E2ETrace_1.E2ETrace.begin(binary, queryArgs, {}, "ttscserver");
        const query = (0, node_child_process_1.spawnSync)(binary, queryArgs, {
            encoding: "utf8",
            maxBuffer: Infinity,
            stdio: ["ignore", "pipe", "pipe"],
            windowsHide: true,
        });
        E2ETrace_1.E2ETrace.result(trace, query);
        if (query.error || query.signal || query.status !== 0) {
            process.stdout.write(query.stdout ?? "");
            process.stderr.write(query.stderr ?? "");
            return nativeExitStatus(query);
        }
        const launch = parseLaunchOptions(query.stdout);
        execution = resolveTtscserverEnv(launch);
    }
    catch (error) {
        process.stderr.write(`ttscserver: ${stripTtscPrefix(formatError(error))}\n`);
        return 1;
    }
    let result;
    try {
        const nativeArgs = [...execution.args, ...args];
        const trace = E2ETrace_1.E2ETrace.begin(binary, nativeArgs, {}, "ttscserver");
        result = (0, node_child_process_1.spawnSync)(binary, nativeArgs, {
            stdio: "inherit",
            env: execution.env,
            windowsHide: true,
        });
        E2ETrace_1.E2ETrace.result(trace, result);
    }
    finally {
        execution.dispose();
    }
    return nativeExitStatus(result);
}
function nativeExitStatus(result) {
    if (result.error) {
        process.stderr.write(`ttscserver: ${result.error.message}\n`);
        return 1;
    }
    if (result.signal) {
        // POSIX convention: 128 + signum so wrappers (bash, npm-script, CI)
        // can decode the signal that killed the child (130 = SIGINT, 143 =
        // SIGTERM, etc.). On Windows, `spawnSync` does not surface a signal
        // (TerminateProcess carries no signum) so this branch is POSIX-only
        // by design; Windows-killed children take the `result.status ?? 1`
        // path below.
        const signum = node_os_1.default.constants.signals[result.signal];
        return typeof signum === "number" ? 128 + signum : 1;
    }
    return result.status ?? 1;
}
/** Validate the private native response without interpreting caller flags. */
function parseLaunchOptions(text) {
    const value = JSON.parse(text);
    if (value === null ||
        typeof value !== "object" ||
        typeof value.lsp !== "boolean" ||
        typeof value.cwd !== "string" ||
        typeof value.tsconfig !== "string" ||
        typeof value.tsconfigExplicit !== "boolean" ||
        typeof value.tsgo !== "string") {
        throw new Error("native host returned malformed launch options");
    }
    return value;
}
const LSP_SELECTION_STABILITY_ATTEMPTS = 3;
/**
 * Build the environment for the native binary. In `--stdio` (LSP) mode the Go
 * binary needs the project tsgo binary plus any LSP-capable plugin sidecars the
 * JS loader resolved from config. Pass the manifest through a private temporary
 * file and inject canonical helper paths so the native host and every later
 * sidecar refresh use the same launch context.
 */
function resolveTtscserverEnv(launch) {
    if (!launch.lsp) {
        // Non-LSP invocations (--version, --help) do not shell out to tsgo.
        return { args: [], dispose() { }, env: process.env };
    }
    const context = resolveLspExecutionContext(launch);
    const env = lspSidecarEnvironment({
        cwd: context.projectContext?.logicalProjectRoot ?? node_path_1.default.resolve(launch.cwd),
        identities: context.identities,
        pluginConfigOrigin: context.projectContext?.pluginConfigOrigin,
        tsgoBinary: context.tsgoBinary,
    });
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_LSP_PLUGINS_JSON", undefined);
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_LSP_PLUGINS_FILE", undefined);
    const lspPlugins = context.nativePlugins.filter((plugin) => plugin.capabilities?.lsp === true);
    const selectionInputs = context.selectionInputs !== undefined &&
        (Object.keys(context.selectionInputs.descriptorFiles).length !== 0 ||
            context.selectionInputs.rawDescriptorFiles !== undefined ||
            context.selectionInputs.workspaceFiles !== undefined ||
            Object.keys(context.selectionInputs.sourceFiles).length !== 0)
        ? context.selectionInputs
        : undefined;
    if (lspPlugins.length === 0 && selectionInputs === undefined) {
        // No transport is needed without plugins or observed selection inputs.
        return { args: [], dispose() { }, env };
    }
    const transport = (0, materializeLSPPluginManifest_1.materializeLSPPluginManifest)({
        initialProjectInputs: Object.fromEntries(context.initialProjectInputs),
        plugins: NativePluginArguments_1.NativePluginArguments.nativePluginEntries(context.nativePlugins),
        projectContext: context.projectContext,
        ...(selectionInputs === undefined ? {} : { selectionInputs }),
        lspPlugins: lspPlugins.map((plugin) => ({
            binary: plugin.binary,
            ...(plugin.capabilities?.projectInputs === true
                ? { initialProjectInputKey: lspPluginTransportKey(plugin) }
                : {}),
            name: plugin.name,
            projectDiagnostics: plugin.capabilities?.projectDiagnostics === true,
            projectInputs: plugin.capabilities?.projectInputs === true,
            projectContextArgs: plugin.capabilities?.projectContextArgs === true,
            stage: plugin.stage,
        })),
    }, context.projectContext ?? node_path_1.default.resolve(launch.cwd));
    // Deliver the manifest as an explicit flag rather than an inherited variable.
    // A native host that predates the flag rejects the invocation instead of
    // starting without the plugins this project declared, and nothing downstream
    // of the host inherits either a path to the manifest or its payload.
    return {
        args: ["--lsp-plugins-file", transport.path],
        dispose: transport.dispose,
        env,
    };
}
function lspSidecarEnvironment(options) {
    const env = SidecarEnvironment_1.SidecarEnvironment.merge(process.env, {
        TTSC_TSGO_BINARY: options.tsgoBinary,
        TTSC_TTSX_BINARY: SidecarEnvironment_1.SidecarEnvironment.read(process.env, "TTSC_TTSX_BINARY") ??
            node_path_1.default.join(__dirname, "..", "..", "..", "launcher", "ttsx.js"),
    });
    const node = (0, resolveNodeBinary_1.resolveNodeBinary)(env, options.cwd, options.identities);
    SidecarEnvironment_1.SidecarEnvironment.write(env, BATCH_ENV_1.BATCH_ENV, undefined);
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_NODE_BINARY", node);
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_NATIVE_PLUGIN_RECORD_ROOT", options.identities?.root);
    SidecarEnvironment_1.SidecarEnvironment.write(env, "TTSC_PLUGIN_CONFIG_DIR", options.pluginConfigOrigin);
    return env;
}
function resolveLspExecutionContext(launch) {
    const cwd = node_path_1.default.resolve(launch.cwd);
    const tsconfig = launch.tsconfigExplicit ? launch.tsconfig : undefined;
    const pluginConfigOrigin = process.env.TTSC_PLUGIN_CONFIG_DIR === undefined ||
        process.env.TTSC_PLUGIN_CONFIG_DIR === ""
        ? undefined
        : node_path_1.default.resolve(cwd, process.env.TTSC_PLUGIN_CONFIG_DIR);
    let initialProject;
    try {
        initialProject = (0, readProjectConfig_1.readProjectConfig)({ cwd, tsconfig });
    }
    catch (error) {
        if (tsconfig) {
            throw error;
        }
        const tsgo = (0, resolveTsgo_1.resolveTsgo)({
            binary: launch.tsgo,
            cwd,
            resolveFrom: __filename,
        });
        return {
            initialProjectInputs: new Map(),
            nativePlugins: [],
            tsgoBinary: tsgo.binary,
        };
    }
    let project = initialProject;
    for (let attempt = 1; attempt <= LSP_SELECTION_STABILITY_ATTEMPTS; attempt++) {
        const loaded = loadLSPProjectPlugins(project, cwd, pluginConfigOrigin);
        const selectedProject = loaded.project;
        const tsgo = (0, resolveTsgo_1.resolveTsgo)({
            binary: launch.tsgo,
            cwd: selectedProject.root,
            resolveFrom: __filename,
        });
        const initialProjectInputs = captureInitialLSPProjectInputs({
            identities: loaded.identities,
            nativePlugins: loaded.nativePlugins,
            pluginConfigOrigin,
            project: selectedProject,
            tsgoBinary: tsgo.binary,
        });
        const confirmationProject = (0, readProjectConfig_1.readProjectConfig)({ cwd, tsconfig });
        const confirmation = loadLSPProjectPlugins(confirmationProject, cwd, pluginConfigOrigin);
        const confirmedProject = confirmation.project;
        const confirmedTsgo = (0, resolveTsgo_1.resolveTsgo)({
            binary: launch.tsgo,
            cwd: confirmedProject.root,
            resolveFrom: __filename,
        });
        const confirmedProjectInputs = captureInitialLSPProjectInputs({
            identities: confirmation.identities,
            nativePlugins: confirmation.nativePlugins,
            pluginConfigOrigin,
            project: confirmedProject,
            tsgoBinary: confirmedTsgo.binary,
        });
        const selectionInputs = (0, captureLSPPluginSelectionInputs_1.captureLSPPluginSelectionInputs)(confirmation);
        if (selectionInputs !== undefined &&
            lspSelectionSignature(selectedProject, loaded.nativePlugins) ===
                lspSelectionSignature(confirmedProject, confirmation.nativePlugins) &&
            initialLSPProjectInputsEqual(initialProjectInputs, confirmedProjectInputs) &&
            [...confirmedProjectInputs.values()].every(initialLSPProjectInputSnapshotIsCurrent_1.initialLSPProjectInputSnapshotIsCurrent)) {
            return {
                initialProjectInputs: confirmedProjectInputs,
                nativePlugins: confirmation.nativePlugins,
                selectionInputs,
                ...(confirmation.identities === undefined
                    ? {}
                    : { identities: confirmation.identities }),
                projectContext: {
                    ...confirmedProject.identity,
                    ...(pluginConfigOrigin === undefined ? {} : { pluginConfigOrigin }),
                },
                tsgoBinary: confirmedTsgo.binary,
            };
        }
        project = confirmedProject;
    }
    throw new Error(`ttscserver: project plugin selection remained unstable across ${LSP_SELECTION_STABILITY_ATTEMPTS} bounded startup attempts`);
}
function loadLSPProjectPlugins(project, cwd, pluginConfigOrigin) {
    // Loaded even for a project that declares no plugin: what selects the
    // plugins, the config chain and the manifests plugin discovery reads, is an
    // input of the session all the same, so adding a plugin later ends it.
    // A load that finds no entry returns before any build.
    return (0, loadProjectPlugins_1.loadProjectPlugins)({
        binary: (0, resolveBinary_1.resolveBinary)() ?? "",
        cwd,
        pluginConfigDir: pluginConfigOrigin,
        tsconfig: project.identity.logicalConfigPath,
    });
}
function captureInitialLSPProjectInputs(options) {
    const snapshots = new Map();
    const pluginsJSON = NativePluginArguments_1.NativePluginArguments.serializeNativePlugins(options.nativePlugins);
    for (const plugin of options.nativePlugins) {
        if (plugin.capabilities?.lsp !== true ||
            plugin.capabilities.projectInputs !== true) {
            continue;
        }
        const transportKey = lspPluginTransportKey(plugin);
        if (snapshots.has(transportKey))
            continue;
        const args = [
            "project-inputs",
            "--tsconfig=" + options.project.path,
            "--plugins-json=" + pluginsJSON,
            "--cwd=" + options.project.root,
        ];
        if (plugin.capabilities.projectContextArgs === true) {
            args.push(...(0, createNativeProjectContextArgs_1.createNativeProjectContextArgs)(options.project, options.pluginConfigOrigin));
        }
        const env = lspSidecarEnvironment({
            cwd: options.project.root,
            identities: options.identities,
            pluginConfigOrigin: options.pluginConfigOrigin,
            tsgoBinary: options.tsgoBinary,
        });
        SidecarEnvironment_1.SidecarEnvironment.write(env, BATCH_ENV_1.BATCH_ENV, "1");
        const result = (0, spawnNative_1.spawnNative)(plugin.binary, args, {
            additionalProjectRoots: (0, projectConsumerRoots_1.projectConsumerRoots)(options.project.identity),
            cwd: options.project.root,
            env,
        });
        if (result.error) {
            throw new Error(`ttscserver: ${plugin.name ?? plugin.binary} project-inputs failed: ${result.error.message}`);
        }
        const stdout = (0, outputText_1.outputText)(result.stdout).trim();
        if (result.status !== 0) {
            const detail = (0, outputText_1.outputText)(result.stderr).trim() || stdout;
            throw new Error(`ttscserver: ${plugin.name ?? plugin.binary} project-inputs failed${detail ? `: ${detail}` : ""}`);
        }
        snapshots.set(transportKey, (0, fingerprintInitialLSPProjectInputSnapshot_1.fingerprintInitialLSPProjectInputSnapshot)(parseInitialLSPProjectInputSnapshot(stdout, plugin)));
    }
    return snapshots;
}
function lspPluginTransportKey(plugin) {
    return (plugin.binary +
        "\0" +
        (plugin.capabilities?.projectContextArgs === true ? "1" : "0"));
}
function initialLSPProjectInputsEqual(left, right) {
    if (left.size !== right.size)
        return false;
    for (const [key, leftSnapshot] of left) {
        const rightSnapshot = right.get(key);
        if (rightSnapshot === undefined ||
            initialLSPProjectInputSnapshotSignature(leftSnapshot) !==
                initialLSPProjectInputSnapshotSignature(rightSnapshot)) {
            return false;
        }
    }
    return true;
}
function initialLSPProjectInputSnapshotSignature(snapshot) {
    const sorted = (values) => [...(values ?? [])].sort();
    const reloadDirectories = sorted(snapshot.reloadDirectories);
    const reloadFiles = sorted(snapshot.reloadFiles);
    return JSON.stringify({
        files: sorted(snapshot.files),
        globs: sorted(snapshot.globs),
        reloadDirectories: reloadDirectories.map((directory) => [
            directory,
            snapshot.reloadDirectoryDigests[directory],
        ]),
        reloadFiles: reloadFiles.map((file) => [
            file,
            snapshot.reloadFileDigests[file],
        ]),
        root: snapshot.root,
    });
}
function parseInitialLSPProjectInputSnapshot(text, plugin) {
    let value;
    try {
        value = JSON.parse(text);
    }
    catch (error) {
        throw new Error(`ttscserver: ${plugin.name ?? plugin.binary} project-inputs returned invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (value === null ||
        typeof value !== "object" ||
        typeof value.root !== "string" ||
        !isStringArray(value.files) ||
        !isStringArray(value.globs) ||
        (value.reloadFiles !== undefined &&
            !isStringArray(value.reloadFiles)) ||
        (value.reloadDirectories !== undefined &&
            !isStringArray(value.reloadDirectories))) {
        throw new Error(`ttscserver: ${plugin.name ?? plugin.binary} project-inputs returned a malformed snapshot`);
    }
    return value;
}
/** Validate contributor path lists before any native-path operation reads them. */
function isStringArray(value) {
    return (Array.isArray(value) && value.every((entry) => typeof entry === "string"));
}
function lspSelectionSignature(project, plugins) {
    return JSON.stringify({
        identity: project.identity,
        plugins: plugins.map((plugin) => ({
            binary: plugin.binary,
            capabilities: plugin.capabilities,
            config: plugin.config,
            contributors: plugin.contributors,
            kind: plugin.kind,
            name: plugin.name,
            source: plugin.source,
            stage: plugin.stage,
        })),
    });
}
function formatError(error) {
    return error instanceof Error ? error.message : String(error);
}
function stripTtscPrefix(message) {
    return message.startsWith("ttsc: ")
        ? message.slice("ttsc: ".length)
        : message;
}
/** Mirror the ttsc helper-binary chmod hint so first-run from npm works. */
function ensureExecutable(binary) {
    if (process.platform === "win32")
        return;
    try {
        node_fs_1.default.accessSync(binary, node_fs_1.default.constants.X_OK);
        return;
    }
    catch {
        try {
            const mode = node_fs_1.default.statSync(binary).mode & 0o777;
            node_fs_1.default.chmodSync(binary, mode | 0o755);
        }
        catch {
            /* spawn will surface the underlying error */
        }
    }
}
//# sourceMappingURL=runTtscserver.js.map