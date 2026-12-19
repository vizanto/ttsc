"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashPluginBuildEnvironment = hashPluginBuildEnvironment;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const RuntimeFilesystem_1 = require("../../../launcher/internal/runtime/RuntimeFilesystem");
const CompilerTarget_1 = require("./CompilerTarget");
const GoEnvironmentReading_1 = require("./GoEnvironmentReading");
const GoSourceInputs_1 = require("./GoSourceInputs");
const GoToolResolution_1 = require("./GoToolResolution");
const PluginBuildEnvironmentWitness_1 = require("./PluginBuildEnvironmentWitness");
const PluginContentIdentities_1 = require("./PluginContentIdentities");
const packagedGoRootIdentity_1 = require("./packagedGoRootIdentity");
const readPosixDirectoryEntries_1 = require("./readPosixDirectoryEntries");
const resolveGoCompiler_1 = require("./resolveGoCompiler");
/**
 * Hash the environment a plugin build is keyed on into `hash`: the Go
 * compiler's executable bytes, the Go build environment `go env` reports for
 * the build's directory (including the selected toolchain version, target, cgo,
 * FIPS, C toolchain commands and SDK identity), and the external toolchain
 * environment cgo reads. Installed ttsc SDKs use their package version and SDK
 * version file. Out-of-package SDKs are identified by their content. Fixed
 * source-build flags enter this same identity, so its binary key and reported
 * source state both distinguish the artifact policy used by native
 * compilation.
 *
 * The declared source/build identity uses these selected observations, so both
 * the plugin cache key (`computeCacheKey`) and the state a transform reports
 * for each source directory (`pluginSourceState`) take it from here, one rule
 * for the build and consumers comparing that selected identity. Failed Go env
 * queries or normalization can fall back to available effective environment
 * values; this is not proof that every Go-reported setting was observed.
 * Command tokens are inspected against the current process cwd and executable
 * search environment; programs a launcher selects by other means remain outside
 * the named-token observation. Native reads and metadata-qualified memos are
 * sequential, not an atomic toolchain snapshot.
 *
 * @param hash What the environment's framed values enter: the key's hash, or
 *   one that digests the environment alone, or both at once.
 * @param goBinary The Go tool the build runs, resolved for `directory`
 *   (`GoToolResolution.resolveGoToolForBuild`), or `undefined` to key on the
 *   environment's own values alone.
 * @param directory The directory the build runs `go` in.
 * @param env The build's effective environment.
 * @param filesystem Reads GOROOT's files for its content identity.
 * @param witness Receives every path whose state the reading depends on and no
 *   variable carries: the Go tool, the Go environment file `go env -w` writes,
 *   the executables the C toolchain commands name, and GOROOT. A consumer that
 *   keeps the reading compares their metadata before reusing it.
 * @param identities Record store that lets a new process prove the GOROOT
 *   corpus and executable bytes from their metadata (`PluginContentIdentities`,
 *   #1722); without it every process reads them.
 * @returns Whether the settings probe established that the launcher handled the
 *   command without delegating.
 * @evidence contracts/common.md#principled-implementation Fixed artifact flags, observed compiler bytes/version, selected reported-or-fallback build values, named command executables and selected SDK files enter the same framed identity used by source-state reporting. Fallback values and metadata-qualified reuse are explicit premises, not complete observation of arbitrary toolchain inputs. GOFLAGS enters without ttsc's own build tags, so the caller's environment reproduces a 7.1 or compiler-batch load's digest; targets and compiler sources are separated by their overlay modules in the build key.
 * @evidence contracts/common.md#clear-and-simple-design Private helpers separate compiler identity, Go-reported settings, external variables and SDK content while sharing one hash sink and optional pre-read witness.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Cache signatures use observed metadata and effective Go settings. Only a matched installed platform package can stand for its SDK tree. The mutable-SDK fallback needs a complete content witness for reuse.
 * @evidence contracts/common.md#meaningful-documentation Native documentation names the input classes and witness purpose; private comments explain context-sensitive compiler memoization and SDK exclusions without treating a passing check as proof.
 * @evidence contracts/portability.md#os-neutral-implementation Node path/stat/process APIs resolve native tool identities; platform-specific executable suffixes and environment lookup are isolated in GoToolResolution, and Go supplies its own effective build settings.
 * @evidence contracts/performance.md#efficient-algorithms A packaged SDK uses two small files and a fixed set of path observations. A mutable SDK walk resolves the root and link targets, inherits physical paths for ordinary descendants, sorts and observes its topology, and reads selected bytes when the aggregate misses. Compiler byte observations retry movement up to three times. Go environment queries and external command resolution add process, path and byte costs.
 * @evidence contracts/performance.md#reuse-equivalent-work Compiler bytes reuse proven native metadata. Mutable SDK aggregates use their complete topology and content witness and reuse physical paths within each walk. Cross-process reuse requires matching separable signatures. The enclosing Go reading reuses GOVERSION and GOROOT under its complete toolchain selection witness.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Compiler, Go-environment-path and SDK maps retain historical distinct tool/context/root keys without eviction; persisted records belong to the single-file collector. SDK population/topology and full individual file reads contribute transient bytes; synchronous probes delegate process/capture lifetime to their owner and do not certify arbitrary descendants are gone. No independent entry/record/file/output byte ceiling is imposed here.
 */
function hashPluginBuildEnvironment(hash, goBinary, directory, env, filesystem, witness, identities, projectRoot) {
    // Fixed artifact policy must invalidate binaries and reported source states
    // together, including binaries cached before this policy was introduced.
    hash.update(JSON.stringify(["source-build-flags", GoSourceInputs_1.GoSourceInputs.BUILD_FLAGS]));
    if (goBinary !== undefined) {
        GoEnvironmentReading_1.GoEnvironmentReading.witnessToolchain(goBinary, directory, env, witness);
        hash.update(JSON.stringify([
            "go",
            resolveGoCompilerIdentity(goBinary, env, directory, witness, identities),
        ]));
    }
    const { local, cgoEnabled } = hashGoBuildEnvironment(hash, goBinary, directory, env, filesystem, witness, identities, projectRoot);
    if (cgoEnabled) {
        hashExternalGoBuildEnvironment(hash, env);
    }
    return local;
}
// Go build environment values that can change the produced binary or decide
// whether `go build` succeeds. Hashed into the plugin cache key so target,
// build-tag, cgo, FIPS, and external-link variants never collide.
const GO_BUILD_ENV_KEYS = [
    "GOOS",
    "GOARCH",
    "GOAMD64",
    "GOARM",
    "GOARM64",
    "GO386",
    "GOMIPS",
    "GOMIPS64",
    "GOPPC64",
    "GORISCV64",
    "GOWASM",
    "GOFLAGS",
    "GOEXPERIMENT",
    "GOFIPS140",
    "GO_EXTLINK_ENABLED",
    "GCCGO",
    "GCCGOTOOLDIR",
    "CGO_ENABLED",
    "AR",
    "CC",
    "CXX",
    "FC",
    "PKG_CONFIG",
    "CGO_CFLAGS",
    "CGO_CFLAGS_ALLOW",
    "CGO_CFLAGS_DISALLOW",
    "CGO_CPPFLAGS",
    "CGO_CPPFLAGS_ALLOW",
    "CGO_CPPFLAGS_DISALLOW",
    "CGO_CXXFLAGS",
    "CGO_CXXFLAGS_ALLOW",
    "CGO_CXXFLAGS_DISALLOW",
    "CGO_FFLAGS",
    "CGO_FFLAGS_ALLOW",
    "CGO_FFLAGS_DISALLOW",
    "CGO_LDFLAGS",
    "CGO_LDFLAGS_ALLOW",
    "CGO_LDFLAGS_DISALLOW",
    "GOTOOLCHAIN",
    "GOVERSION",
    "GOROOT",
];
const GO_BUILD_CGO_ENV_KEYS = [
    "GCCGO",
    "GCCGOTOOLDIR",
    "AR",
    "CC",
    "CXX",
    "FC",
    "PKG_CONFIG",
    "CGO_CFLAGS",
    "CGO_CFLAGS_ALLOW",
    "CGO_CFLAGS_DISALLOW",
    "CGO_CPPFLAGS",
    "CGO_CPPFLAGS_ALLOW",
    "CGO_CPPFLAGS_DISALLOW",
    "CGO_CXXFLAGS",
    "CGO_CXXFLAGS_ALLOW",
    "CGO_CXXFLAGS_DISALLOW",
    "CGO_FFLAGS",
    "CGO_FFLAGS_ALLOW",
    "CGO_FFLAGS_DISALLOW",
    "CGO_LDFLAGS",
    "CGO_LDFLAGS_ALLOW",
    "CGO_LDFLAGS_DISALLOW",
];
const GO_BUILD_CGO_ENV_KEY_SET = new Set(GO_BUILD_CGO_ENV_KEYS);
const GO_BUILD_BASE_ENV_KEYS = GO_BUILD_ENV_KEYS.filter((key) => !GO_BUILD_CGO_ENV_KEY_SET.has(key));
const GO_BUILD_COMMAND_ENV_KEYS = new Set([
    "AR",
    "CC",
    "CXX",
    "FC",
    "GCCGO",
    "PKG_CONFIG",
]);
const EXTERNAL_GO_BUILD_ENV_KEYS = [
    "CPATH",
    "C_INCLUDE_PATH",
    "CPLUS_INCLUDE_PATH",
    "DYLD_LIBRARY_PATH",
    "INCLUDE",
    "LD_LIBRARY_PATH",
    "LIB",
    "LIBRARY_PATH",
    "LIBPATH",
    "MACOSX_DEPLOYMENT_TARGET",
    "OBJC_INCLUDE_PATH",
    "PKG_CONFIG_ALLOW_SYSTEM_CFLAGS",
    "PKG_CONFIG_ALLOW_SYSTEM_LIBS",
    "PKG_CONFIG_LIBDIR",
    "PKG_CONFIG_PATH",
    "PKG_CONFIG_SYSROOT_DIR",
    "PKG_CONFIG_TOP_BUILD_DIR",
    "SDKROOT",
];
// This memo shares only the launcher's bytes across environments and working
// directories. Go reports the selected toolchain's GOVERSION with GOROOT in
// the same probe so a module edit cannot inherit the previous version.
const goCompilerIdentityCache = new Map();
function resolveGoCompilerIdentity(goBinary, env = process.env, cwd = process.cwd(), witness, identities) {
    const selected = GoToolResolution_1.GoToolResolution.resolveGoToolForBuild(goBinary, env, cwd, witness);
    const resolved = process.platform === "win32"
        ? resolveRealPath(selected)
        : resolveExecutableIdentityPath(selected, env, cwd);
    const candidateWitness = new Map();
    PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(candidateWitness, resolved);
    const candidateKey = goCompilerIdentityMemoKey(resolved);
    if (candidateKey !== null) {
        const cached = goCompilerIdentityCache.get(candidateKey);
        if (cached !== undefined) {
            for (const [file, signature] of candidateWitness)
                if (witness !== undefined && !witness.has(file))
                    witness.set(file, signature);
            return cached;
        }
    }
    // Bracket the byte reading; an executable that keeps moving refuses reuse.
    let identity = "missing";
    for (let attempt = 0; attempt < 3; attempt += 1) {
        const observed = new Map();
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(observed, resolved);
        const memoKey = goCompilerIdentityMemoKey(resolved);
        identity = node_fs_1.default.existsSync(resolved)
            ? `sha256:${hashExecutable(resolved, identities)}`
            : "missing";
        if (!PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.holds(observed))
            continue;
        for (const [file, signature] of observed)
            if (witness !== undefined && !witness.has(file))
                witness.set(file, signature);
        if (memoKey !== null)
            goCompilerIdentityCache.set(memoKey, identity);
        return identity;
    }
    PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.refuse(witness, resolved);
    return identity;
}
// A missing stat skips memo reuse. Metadata must describe the physical image.
function goCompilerIdentityMemoKey(resolved) {
    try {
        const stat = node_fs_1.default.statSync(resolved, { bigint: true });
        return [
            resolved,
            stat.dev,
            stat.ino,
            stat.mode,
            stat.size,
            stat.mtimeNs,
            stat.ctimeNs,
        ].join("\0");
    }
    catch {
        return null;
    }
}
/**
 * The content digest of an executable, proven from its metadata in a process
 * that has the record store (#1722) and read in full otherwise.
 */
function hashExecutable(file, identities) {
    return PluginContentIdentities_1.PluginContentIdentities.digest(identities, "executable", file, (references) => PluginContentIdentities_1.PluginContentIdentities.fileObservation(references, file), () => hashFile(file));
}
function resolveExecutableIdentityPath(binary, env = process.env, cwd = process.cwd(), witness) {
    const resolved = findExecutablePath(binary, env, cwd, witness);
    return resolved === null ? binary : resolveRealPath(resolved);
}
function findExecutablePath(binary, env, cwd, witness) {
    for (const candidate of GoToolResolution_1.GoToolResolution.executableSearchBases(binary, env, cwd, witness)) {
        const resolved = findExecutableCandidate(candidate, env);
        if (resolved !== null)
            return resolved;
    }
    return null;
}
function findExecutableCandidate(candidate, env) {
    if (GoToolResolution_1.GoToolResolution.isExecutableFile(candidate))
        return candidate;
    if (process.platform !== "win32")
        return null;
    // Probe every PATHEXT extension, not just `.exe`, so a compiler backed by a
    // `.cmd`/`.bat` wrapper is both launched correctly and hashed into the cache
    // key. Otherwise the wrapper reads as missing and changes do not invalidate
    // the cached plugin binary.
    for (const ext of GoToolResolution_1.GoToolResolution.windowsExecutableExtensions(env)) {
        const executable = `${candidate}${ext}`;
        if (GoToolResolution_1.GoToolResolution.isExecutableFile(executable))
            return executable;
    }
    return null;
}
function resolveRealPath(location) {
    try {
        const physical = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(location);
        return RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(physical) === undefined
            ? physical
            : location;
    }
    catch {
        return location;
    }
}
function hashFile(file) {
    const hash = node_crypto_1.default.createHash("sha256");
    hash.update(node_fs_1.default.readFileSync(file));
    return hash.digest("hex");
}
function hashGoBuildEnvironment(hash, goBinary, cwd, env, filesystem, witness, identities, projectRoot) {
    const { values, local, cgoEnabled } = resolveGoBuildEnvironment(goBinary, cwd, env, filesystem, witness, identities, projectRoot);
    for (const key of GO_BUILD_ENV_KEYS) {
        const value = values.get(key);
        if (value !== undefined && value !== "") {
            hash.update(JSON.stringify([key, value]));
        }
    }
    return { local, cgoEnabled };
}
function resolveGoBuildEnvironment(goBinary, cwd, env, filesystem, witness, identities, projectRoot) {
    const values = new Map();
    let local = false;
    let cgoEnabled = env.CGO_ENABLED !== "0";
    if (goBinary !== undefined) {
        const compiler = SidecarEnvironment_1.SidecarEnvironment.read(env, "GOROOT")
            ? undefined
            : (0, resolveGoCompiler_1.resolveGoCompiler)(env);
        const packageManifest = compiler?.binary === goBinary ? compiler.packageManifest : undefined;
        if (packageManifest !== undefined)
            PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(witness, packageManifest);
        const reading = GoEnvironmentReading_1.GoEnvironmentReading.read(goBinary, cwd, env, GO_BUILD_BASE_ENV_KEYS, witness, identities, projectRoot);
        if (reading === undefined ||
            typeof reading.values.GOVERSION !== "string" ||
            reading.values.GOVERSION === "")
            PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.requireToolchainProbe(witness);
        if (reading !== undefined) {
            local = reading.local;
            cgoEnabled = reading.values.CGO_ENABLED !== "0";
            const cgoReading = cgoEnabled
                ? GoEnvironmentReading_1.GoEnvironmentReading.read(goBinary, cwd, env, GO_BUILD_CGO_ENV_KEYS, witness, identities, projectRoot)
                : undefined;
            try {
                for (const key of GO_BUILD_BASE_ENV_KEYS) {
                    const raw = reading.values[key];
                    if (typeof raw === "string" && raw !== "") {
                        values.set(key, normalizeGoBuildEnvValue(key, raw, env, filesystem, witness, identities, reading.local ? packageManifest : undefined));
                    }
                }
                if (cgoReading !== undefined) {
                    for (const key of GO_BUILD_CGO_ENV_KEYS) {
                        const raw = cgoReading.values[key];
                        if (typeof raw === "string" && raw !== "") {
                            values.set(key, normalizeGoBuildEnvValue(key, raw, env, filesystem, witness, identities, cgoReading.local ? packageManifest : undefined));
                        }
                    }
                }
            }
            catch {
                // Fall back to the effective env below; a cache key is still better
                // than failing before `go build` can produce the actionable error.
            }
        }
    }
    const fallbackKeys = cgoEnabled ? GO_BUILD_ENV_KEYS : GO_BUILD_BASE_ENV_KEYS;
    for (const key of fallbackKeys) {
        if (values.has(key))
            continue;
        const value = env[key];
        if (value !== undefined && value !== "") {
            values.set(key, normalizeGoBuildEnvValue(key, value, env, filesystem, witness, identities));
        }
    }
    return { values, local, cgoEnabled };
}
function normalizeGoBuildEnvValue(key, value, env, filesystem, witness, identities, packageManifest) {
    if (key === "GOROOT") {
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(witness, value);
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(witness, node_path_1.default.join(value, "VERSION"));
        if (packageManifest !== undefined) {
            const packaged = (0, packagedGoRootIdentity_1.packagedGoRootIdentity)(packageManifest, value, filesystem, witness);
            if (packaged !== undefined)
                return packaged;
        }
        return resolveGoRootCacheIdentity(value, filesystem, witness, identities);
    }
    if (key === "GOFLAGS") {
        // ttsc's synthesized build tags (7.1 target and compiler batch hook) are
        // not the caller's Go environment. Omitting them lets a reader holding the
        // caller's environment reproduce a source state a load reported; the build
        // key separates targets and compiler sources through their overlay modules
        // instead.
        return CompilerTarget_1.CompilerTarget.withoutTag(value);
    }
    if (GO_BUILD_COMMAND_ENV_KEYS.has(key)) {
        return `${value}\0${resolveCommandCacheIdentity(value, env, witness, identities)}`;
    }
    return value;
}
/**
 * The content identity of a C toolchain command such as `CC`, split as Go
 * splits it, with every token that names an executable file hashed.
 *
 * Go runs the value as a command and its arguments (`cmd/internal/quoted`), so
 * a launcher such as `ccache gcc` or a wrapper followed by the compiler it
 * delegates to names more than one program the build runs. Hashing only the
 * first token would keep the key when the delegated compiler is replaced. A
 * token that names no executable file, a flag, is part of the command's text,
 * which the key carries beside this identity. A program a launcher finds by its
 * own means, not named in the command, is outside what the command can show.
 */
function resolveCommandCacheIdentity(command, env, witness, identities) {
    const tokens = splitGoCommand(command);
    if (tokens === null) {
        return `command:unterminated:${command}`;
    }
    const [executable, ...args] = tokens;
    if (executable === undefined) {
        return "command:empty";
    }
    const resolved = resolveExecutableIdentityPath(executable, env, process.cwd(), witness);
    PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(witness, resolved);
    if (!node_fs_1.default.existsSync(resolved)) {
        return `command:missing:${executable}`;
    }
    let identity;
    try {
        identity = `command:sha256:${hashExecutable(resolved, identities)}`;
    }
    catch {
        return `command:unreadable:${resolved}`;
    }
    args.forEach((arg, index) => {
        const operand = resolveExecutableIdentityPath(arg, env, process.cwd(), witness);
        if (!GoToolResolution_1.GoToolResolution.isExecutableFile(operand))
            return;
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(witness, operand);
        try {
            identity += `;${index + 1}:sha256:${hashExecutable(operand, identities)}`;
        }
        catch {
            identity += `;${index + 1}:unreadable:${operand}`;
        }
    });
    return identity;
}
/**
 * Split a command value the way Go's `cmd/internal/quoted.Split` does:
 * whitespace separates fields, and a field may be wrapped whole in single or
 * double quotes, with nothing unescaped inside. `null` for an unterminated
 * quote, which Go rejects.
 */
function splitGoCommand(command) {
    const fields = [];
    let rest = command;
    const space = (char) => char === " " || char === "\t" || char === "\n" || char === "\r";
    while (rest.length !== 0) {
        let start = 0;
        while (start < rest.length && space(rest[start]))
            start += 1;
        rest = rest.slice(start);
        if (rest.length === 0)
            break;
        const quote = rest[0];
        if (quote === '"' || quote === "'") {
            const end = rest.indexOf(quote, 1);
            if (end === -1)
                return null;
            fields.push(rest.slice(1, end));
            rest = rest.slice(end + 1);
            continue;
        }
        let end = 0;
        while (end < rest.length && !space(rest[end]))
            end += 1;
        fields.push(rest.slice(0, end));
        rest = rest.slice(end);
    }
    return fields;
}
function hashExternalGoBuildEnvironment(hash, env) {
    for (const key of EXTERNAL_GO_BUILD_ENV_KEYS) {
        const value = env[key];
        if (value !== undefined && value !== "") {
            hash.update(JSON.stringify([key, value]));
        }
    }
}
// GOROOT is usually stable but its selected source/tool payloads contribute to
// every plugin key. Retain only the final aggregate
// identity, guarded by a fresh metadata/topology manifest on every call. A
// changed or incomplete manifest falls through to the record store, then to a
// full content read.
//
// WARNING (#1186, #1722): this map lives only as long as the process. #1186
// stopped at it, so every CLI launch, worker and bundler restart still read the
// whole SDK (3,723 files, 135 MB for the bundled toolchain). The record store
// below is what carries the identity across processes; never drop it in favor
// of this memo alone.
const goRootIdentityCache = new Map();
function resolveGoRootCacheIdentity(goRoot, filesystem, witness, identities) {
    const realpath = (file) => {
        const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(file);
        return raw === undefined && filesystem.realpath !== undefined
            ? filesystem.realpath(file)
            : RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(raw ?? file);
    };
    // Resolve the root once. A physical byte witness still identifies a raw
    // target, while filesystem operations keep using the reported usable alias.
    // Ordinary subdirectories inherit
    // `path.join(physical, entry.name)` because Dirent distinguishes symlinks and
    // junctions, and symlinked directories pass their already-resolved target so
    // `realpathSync.native` runs once for the root and once per actual link.
    let rootPhysical;
    const resolved = (() => {
        try {
            rootPhysical = realpath(goRoot);
            return RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(rootPhysical) === undefined
                ? rootPhysical
                : goRoot;
        }
        catch {
            return goRoot;
        }
    })();
    if (!node_fs_1.default.existsSync(resolved)) {
        return `missing:${goRoot}`;
    }
    const snapshot = collectGoRootIdentitySnapshot(resolved, witness, identities?.references, realpath, filesystem.readRawFile !== undefined, rootPhysical);
    if (!snapshot.complete)
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.refuse(witness, resolved);
    if (snapshot.complete) {
        const cached = goRootIdentityCache.get(resolved);
        if (cached?.signature === snapshot.signature) {
            return cached.identity;
        }
    }
    // The first observation is the snapshot the witness just recorded; a second
    // one, after the content read, brackets that read for publication.
    let observed = 0;
    const identity = PluginContentIdentities_1.PluginContentIdentities.digest(snapshot.complete ? identities : undefined, "goroot", resolved, (references) => {
        const current = observed++ === 0
            ? snapshot
            : collectGoRootIdentitySnapshot(resolved, undefined, references, realpath, filesystem.readRawFile !== undefined);
        return current.complete
            ? { separable: current.separable, signature: current.signature }
            : undefined;
    }, () => {
        const hash = node_crypto_1.default.createHash("sha256");
        hash.update(JSON.stringify(snapshot.topology));
        for (const file of snapshot.files) {
            const relative = sdkRelative(resolved, file);
            const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(file);
            const contents = raw === undefined
                ? filesystem.readFile(file)
                : filesystem.readRawFile?.(raw);
            if (contents === undefined)
                continue;
            hash.update(JSON.stringify([relative, contents.length]));
            hash.update(contents);
        }
        return `sha256:${hash.digest("hex")}`;
    });
    if (snapshot.complete) {
        goRootIdentityCache.set(resolved, {
            identity,
            signature: snapshot.signature,
        });
    }
    return identity;
}
function collectGoRootIdentitySnapshot(root, witness, references, realpath, canReadRawFiles, rootPhysical) {
    const out = [];
    const state = { complete: true, separable: references !== undefined };
    const topology = [];
    walkGoRootIdentity(root, out, topology, state, witness, realpath, rootPhysical);
    if (out.some((file) => file.includes("\0"))) {
        const names = new Map(out.map((file) => [file, sdkRelative(root, file)]));
        out.sort((left, right) => {
            const a = names.get(left);
            const b = names.get(right);
            return a < b ? -1 : a > b ? 1 : 0;
        });
    }
    else
        out.sort();
    const signature = node_crypto_1.default.createHash("sha256");
    signature.update(JSON.stringify(topology));
    for (const file of out) {
        const relative = sdkRelative(root, file);
        try {
            const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(file);
            if (raw !== undefined && !canReadRawFiles)
                state.complete = false;
            const stats = node_fs_1.default.statSync(raw ?? file, { bigint: true });
            PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(witness, file, stats);
            if (!stats.isFile()) {
                state.complete = false;
                continue;
            }
            if (references === undefined ||
                !PluginContentIdentities_1.PluginContentIdentities.separable(references, stats))
                state.separable = false;
            signature.update([
                relative,
                stats.dev,
                stats.ino,
                stats.mode,
                stats.size,
                stats.mtimeNs,
                stats.ctimeNs,
            ].join("\0"));
            signature.update("\n");
        }
        catch {
            state.complete = false;
        }
    }
    return {
        complete: state.complete,
        files: out,
        topology,
        signature: signature.digest("hex"),
        separable: state.separable,
    };
}
function walkGoRootIdentity(root, out, topology, state, witness, realpath = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness, rootPhysical) {
    // Go follows SDK junctions and file links. Observe the same target, including
    // link topology, rather than certifying an incomplete ordinary-file tree.
    // A physical directory is expanded once per selection policy; repeated
    // aliases and cycles remain explicit edges without unbounded recursion.
    const pending = [
        { dir: root, physical: rootPhysical },
    ];
    const visited = new Set();
    while (pending.length !== 0) {
        const { dir, physical: knownPhysical } = pending.pop();
        const relative = sdkRelative(root, dir);
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(witness, dir);
        let entries;
        let physical;
        try {
            physical = knownPhysical ?? realpath(dir);
            const target = sdkRelative(root, physical);
            topology.push(JSON.stringify([relative, target]));
            // The SDK root selects compiler/source regions. Within any selected
            // region, every payload can contribute through imports, embeds or tools.
            // A source alias back to the root therefore needs its broader expansion.
            const policy = relative === "" ? "root" : "selected-subtree";
            const key = JSON.stringify([physical, policy]);
            if (visited.has(key))
                continue;
            visited.add(key);
            entries = sdkDirectoryEntries(dir);
        }
        catch {
            state.complete = false;
            continue;
        }
        for (const entry of entries) {
            const file = sdkJoin(dir, entry.name);
            const rel = sdkRelative(root, file);
            let directory = entry.isDirectory();
            let regular = entry.isFile();
            let entryPhysical = directory
                ? sdkJoin(physical, entry.name)
                : undefined;
            if (entry.isSymbolicLink()) {
                if (!shouldHashGoRootPath(rel, true) &&
                    !shouldHashGoRootPath(rel, false))
                    continue;
                PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.addLink(witness, file);
                PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.add(witness, file);
                try {
                    const native = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(file) ?? file;
                    const target = process.platform === "win32"
                        ? node_fs_1.default.readlinkSync(native)
                        : sdkPathSpelling(node_fs_1.default.readlinkSync(native, { encoding: "buffer" }));
                    topology.push(JSON.stringify([rel, "link", target]));
                    const stats = node_fs_1.default.statSync(native, { bigint: true });
                    directory = stats.isDirectory();
                    regular = stats.isFile();
                    const linkTarget = realpath(file);
                    entryPhysical = linkTarget;
                    topology.push(JSON.stringify([rel, sdkRelative(root, linkTarget)]));
                }
                catch (error) {
                    const code = error.code;
                    if (code !== "ENOENT" && code !== "ENOTDIR")
                        state.complete = false;
                    else {
                        // A stable dangling target is an observed absence, not unreadable
                        // environment state. Go can build packages that do not use it;
                        // following-target and link witnesses reject later appearances
                        // and retargeting before publication or environment reuse.
                        try {
                            if (!node_fs_1.default
                                .lstatSync(RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(file) ?? file)
                                .isSymbolicLink())
                                state.complete = false;
                            else
                                topology.push(JSON.stringify([rel, "missing-target"]));
                        }
                        catch {
                            state.complete = false;
                        }
                    }
                    continue;
                }
            }
            if (directory && shouldHashGoRootPath(rel, true))
                pending.push({ dir: file, physical: entryPhysical });
            else if (regular && shouldHashGoRootPath(rel, false))
                out.push(file);
        }
    }
}
/**
 * Read the common string listing once. A raw POSIX parent or an ambiguous name
 * requires the byte listing, including when an unknown Dirent kind makes Node
 * look up a lossy string name and report a missing entry.
 */
function sdkDirectoryEntries(dir) {
    const posix = process.platform !== "win32";
    const raw = posix ? RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(dir) : undefined;
    if (raw === undefined) {
        try {
            const entries = node_fs_1.default.readdirSync(dir, { withFileTypes: true });
            if (!posix || !entries.some((entry) => entry.name.includes("\ufffd")))
                return entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
        }
        catch (error) {
            if (!posix || error.code !== "ENOENT")
                throw error;
        }
    }
    return (0, readPosixDirectoryEntries_1.readPosixDirectoryEntries)(raw ?? dir).sort((a, b) => Buffer.compare(a.name, b.name));
}
/** Append one native directory entry without replacing undecodable bytes. */
function sdkJoin(parent, name) {
    const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(parent);
    if (raw === undefined && typeof name === "string")
        return node_path_1.default.join(parent, name);
    const directory = raw ?? Buffer.from(parent);
    const separator = directory.at(-1) === 0x2f ? "" : "/";
    return RuntimeFilesystem_1.RuntimeFilesystem.nativePathWitness(Buffer.concat([directory, Buffer.from(separator), Buffer.from(name)]));
}
/** Relative POSIX bytes use a reversible spelling per path component. */
function sdkRelative(root, file) {
    const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(file);
    if (raw === undefined)
        return node_path_1.default.relative(root, file).split(node_path_1.default.sep).join("/");
    return node_path_1.default.posix
        .relative(Buffer.from(root).toString("latin1"), raw.toString("latin1"))
        .split("/")
        .map((component) => sdkPathSpelling(Buffer.from(component, "latin1")))
        .join("/");
}
/** NUL keeps native spellings and framed POSIX byte spellings disjoint. */
function sdkPathSpelling(bytes) {
    const spelling = bytes.toString();
    return Buffer.from(spelling).equals(bytes)
        ? spelling
        : `\0${bytes.toString("base64url")}`;
}
function shouldHashGoRootPath(rel, isDir) {
    if (rel === "")
        return true;
    const parts = rel.split("/");
    const first = parts[0];
    if (parts.length === 1) {
        if (isDir)
            return ["bin", "pkg", "src", "lib"].includes(first);
        return ["VERSION", "go.env"].includes(first);
    }
    return ["bin", "pkg", "src", "lib"].includes(first);
}
//# sourceMappingURL=hashPluginBuildEnvironment.js.map