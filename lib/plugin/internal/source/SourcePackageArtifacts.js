"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SourcePackageArtifacts = void 0;
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = __importDefault(require("node:util"));
const SidecarEnvironment_1 = require("../../../compiler/internal/sharedHost/SidecarEnvironment");
const ConfigJsonText_1 = require("../../../internal/ConfigJsonText");
const E2ETrace_1 = require("../../../internal/E2ETrace");
const HeldTerminationSignals_1 = require("../../../internal/HeldTerminationSignals");
const OwnedSynchronousProcess_1 = require("../../../internal/OwnedSynchronousProcess");
const SourceNativeRetirement_1 = require("../../../internal/SourceNativeRetirement");
const GoSourceInputs_1 = require("./GoSourceInputs");
const SourceBuildCacheLayout_1 = require("./SourceBuildCacheLayout");
const spawnGoTool_1 = require("./spawnGoTool");
/**
 * Select and prepare a local publisher package cache for an actual cold Go
 * build.
 *
 * The release package may pin an authenticated manifest digest. Explicit local
 * experiments may instead supply both a manifest path and its separately
 * trusted digest. Every candidate must match the selected stock-Go tuple, and
 * the Go client still decides hits from its complete ActionIDs. Preparation is
 * optional; a launched helper failure remains a terminal Go build failure.
 *
 * @evidence contracts/common.md#principled-implementation The selected release or explicit operator digest authenticates manifest bytes, a stock-Go tuple probe limits coverage to effective CGO=0, and Go's GOCACHEPROG retains final action authority.
 * @evidence contracts/common.md#clear-and-simple-design One cold-build selector owns opt-in, trust, tuple, preparation and program quoting, returning an environment copy only after complete admission.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts An absent pack, user cache program, unsupported Go tuple or failed preparation selects ordinary Go before launch; an active helper error is never replayed as an apparent cache miss.
 * @evidence contracts/common.md#meaningful-documentation The comment distinguishes optional preparation from terminal active-helper failure and explains both trust sources.
 * @evidence contracts/portability.md#os-neutral-implementation Native path and platform package resolution choose the host helper; Go's quoted argument grammar is applied without shell expansion on Windows or POSIX.
 * @evidence contracts/performance.md#efficient-algorithms Only cold builds read at most 16 MiB of manifest bytes, hash the bounded value, probe the Go tool once, and request at most eight bounded packs; exact executable hits never call this selector.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Shared local pack admission is performed by the helper; this selector retains no memo that could outlive a changed effective environment.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The existing native task owns the bounded helper subprocess and guards its artifact root; the helper owns downloaded staging, while this call retains only bounded JSON and output buffers.
 */
var SourcePackageArtifacts;
(function (SourcePackageArtifacts) {
    /**
     * Record a cold build's real materialized Go package population for sealing.
     * The operator owns the explicit output root and the records retain local
     * paths until a release publisher consumes and removes them.
     *
     * @evidence contracts/common.md#principled-implementation Only an explicit absolute publisher root and an unused local cache program admit recording; Go list and the subsequent build inspect the same materialized workspace and effective environment.
     * @evidence contracts/common.md#clear-and-simple-design One record directory holds Go package receipts, the action graph and its private overlay, while ordinary builds receive null.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Go computes and records its own actions; this step never hashes package names into cache identities or replaces an existing caller program.
     * @evidence contracts/common.md#meaningful-documentation The comment names the explicit authority, sensitive local receipts and who cleans them after publication.
     * @evidence contracts/portability.md#os-neutral-implementation Native path construction and the shared Go command owner handle host quoting, working directories and native process completion.
     * @evidence contracts/performance.md#efficient-algorithms Only explicit publisher builds collect at most 256 MiB of Go package receipts before the actual build; ordinary and exact-executable paths do not run this mode.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Publisher output is exclusive for one cold attempt and cannot be reused as evidence for a different materialized workspace.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The native scope guards the record directory, a byte cap bounds the saved Go output, and the operator owns its eventual deletion after sealing.
     */
    function record(opts) {
        const root = SidecarEnvironment_1.SidecarEnvironment.read(opts.env, "TTSC_PACKAGE_ARTIFACT_RECORD_DIR");
        if (root === undefined)
            return null;
        if (!node_path_1.default.isAbsolute(root))
            throw new Error("ttsc: publisher record directory must be absolute");
        if (SidecarEnvironment_1.SidecarEnvironment.read(opts.env, "GOCACHEPROG"))
            throw new Error("ttsc: publisher recording requires an unused GOCACHEPROG");
        const helper = resolveHelper(opts.env);
        if (helper === null)
            throw new Error("ttsc: publisher recording requires a prebuilt cache helper");
        const sourceCommit = SidecarEnvironment_1.SidecarEnvironment.read(opts.env, "TTSC_PACKAGE_ARTIFACT_SOURCE_COMMIT");
        const packURLBase = SidecarEnvironment_1.SidecarEnvironment.read(opts.env, "TTSC_PACKAGE_ARTIFACT_PACK_URL_BASE");
        const packName = SidecarEnvironment_1.SidecarEnvironment.read(opts.env, "TTSC_PACKAGE_ARTIFACT_PACK_NAME");
        if (!sourceCommit ||
            !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(sourceCommit) ||
            !packURLBase ||
            !packName ||
            !/^[a-z0-9-]{1,80}$/.test(packName))
            throw new Error("ttsc: publisher recording needs a source commit, pack URL base and safe pack name");
        const identity = node_crypto_1.default
            .createHash("sha256")
            .update(`${opts.pluginName}\0${opts.key}`)
            .digest("hex");
        node_fs_1.default.mkdirSync(root, { recursive: true });
        const directory = node_path_1.default.join(root, identity);
        node_fs_1.default.mkdirSync(directory);
        SourceNativeRetirement_1.SourceNativeRetirement.registerSharedRoot(directory);
        const packages = node_path_1.default.join(directory, "packages.json");
        const actionGraph = node_path_1.default.join(directory, "actiongraph.json");
        // The listing describes the build that follows, so it takes the same
        // artifact flags, which also keep Go away from an enclosing repository.
        const listed = (0, spawnGoTool_1.spawnGoTool)(opts.goBinary, ["list", ...GoSourceInputs_1.GoSourceInputs.BUILD_FLAGS, "-deps", "-json", opts.entry], {
            cwd: opts.cwd,
            projectRoot: opts.projectRoot,
            encoding: "utf8",
            env: opts.env,
            windowsHide: true,
        });
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        if (listed.error || listed.status !== 0)
            throw new Error(`ttsc: publisher package receipts failed: ${listed.stderr || listed.error}`);
        if (Buffer.byteLength(listed.stdout, "utf8") > 256 << 20)
            throw new Error("ttsc: publisher package receipts exceed 256 MiB");
        node_fs_1.default.writeFileSync(packages, listed.stdout, { encoding: "utf8", flag: "wx" });
        const program = [helper, "-root", node_path_1.default.join(directory, "overlay")]
            .map(quoteGoArgument)
            .join(" ");
        process.stderr.write(`ttsc: recording Go package actions in ${directory}\n`);
        const outputDir = node_path_1.default.join(directory, "sealed");
        return {
            env: { ...opts.env, GOCACHEPROG: program },
            actionGraph,
            helper,
            outputDir,
            sealArgs: [
                "-seal",
                "-root",
                node_path_1.default.join(directory, "overlay"),
                "-go",
                opts.goBinary,
                "-actiongraph",
                actionGraph,
                "-packages",
                packages,
                "-release",
                opts.ttscVersion,
                "-source-commit",
                sourceCommit,
                "-pack-url-base",
                packURLBase,
                "-pack-name",
                packName,
                "-out",
                outputDir,
            ],
        };
    }
    SourcePackageArtifacts.record = record;
    /**
     * Seal a successful publisher build before its materialized Go sources
     * retire. The explicit record owner keeps the resulting immutable pack and
     * digest.
     *
     * @evidence contracts/common.md#principled-implementation Sealing runs while the exact source workspace and Go receipts still exist, so source diagnostics come from the successful build rather than a reconstructed approximation.
     * @evidence contracts/common.md#clear-and-simple-design The recorded plan owns one helper invocation and one bounded release receipt.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Publisher failure is terminal for this explicit recording attempt; it cannot publish an unsealed executable while claiming artifact evidence.
     * @evidence contracts/common.md#meaningful-documentation The comment states the materialized-source lifetime requirement and output owner.
     * @evidence contracts/portability.md#os-neutral-implementation The prebuilt native helper receives separate arguments through the owned synchronous process seam.
     * @evidence contracts/performance.md#efficient-algorithms Sealing runs only after an explicitly recorded cold build and streams package bodies through the native helper.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work One successful build supplies one source/action population; its release receipt is not reused for another build.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The native task keeps source and record roots guarded until the helper exits; output retention transfers to the explicit publisher directory.
     */
    function seal(recording) {
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        const result = launch(recording.helper, recording.sealArgs, recording.env);
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        if (result.status !== 0)
            throw new Error(`ttsc: publisher package sealing failed: ${result.stderr}`);
        let receipt;
        try {
            receipt = JSON.parse(result.stdout);
        }
        catch {
            throw new Error("ttsc: publisher sealing returned an invalid receipt");
        }
        if (receipt === null ||
            typeof receipt !== "object" ||
            !("manifestSHA256" in receipt) ||
            typeof receipt.manifestSHA256 !== "string" ||
            !/^[0-9a-f]{64}$/.test(receipt.manifestSHA256))
            throw new Error("ttsc: publisher sealing returned an invalid manifest digest");
        process.stderr.write(`ttsc: sealed publisher package actions in ${recording.outputDir}; manifest SHA-256 ${receipt.manifestSHA256}\n`);
    }
    SourcePackageArtifacts.seal = seal;
    /**
     * Return the prepared helper environment, or the unchanged environment and a
     * bounded reason when the optional backend cannot be selected.
     *
     * @evidence contracts/common.md#principled-implementation Explicit opt-in, caller cache authority, release digest, matching Go tuple and fully admitted packs precede a GOCACHEPROG assignment.
     * @evidence contracts/common.md#clear-and-simple-design Every refusal returns the same environment and one reason; successful preparation returns a copied environment and receipt.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A manifest supplied by an untrusted path cannot self-authenticate, and a failed preflight never starts Go under an unprepared helper.
     * @evidence contracts/common.md#meaningful-documentation The return contract identifies the ordinary path and the success path without implying package hits.
     * @evidence contracts/portability.md#os-neutral-implementation Node path resolution and environment-name identity work across platforms; Go's own quoted command arguments carry spaces without a shell.
     * @evidence contracts/performance.md#efficient-algorithms Only an opted-in cold build reads bounded manifest bytes and runs one tuple plus one preparation process; Go performs any later per-action lookup locally.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work No positive tuple or preparation result is memoized across source-build invocations.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The task's native retirement guard covers the shared artifact root before the helper runs; the child owner settles each synchronous process and the Go helper owns its staging cleanup.
     */
    function prepare(opts) {
        const optedIn = SidecarEnvironment_1.SidecarEnvironment.read(opts.env, "TTSC_PACKAGE_ARTIFACTS") === "1";
        const ordinary = (reason) => {
            E2ETrace_1.E2ETrace.capabilityResolution("plugin-package-artifacts", {
                pluginName: opts.pluginName,
                reason,
                selected: false,
            });
            if (optedIn && !opts.quiet)
                process.stderr.write(`ttsc: package artifacts unavailable (${reason}); using ordinary Go cache.\n`);
            return { env: opts.env, reason };
        };
        if (!optedIn)
            return ordinary("disabled");
        if (SidecarEnvironment_1.SidecarEnvironment.read(opts.env, "GOCACHEPROG"))
            return ordinary("caller-gocacheprog");
        const helper = resolveHelper(opts.env);
        if (helper === null)
            return ordinary("helper-unavailable");
        const release = resolveManifest(opts.env);
        if (release === null)
            return ordinary("manifest-unavailable");
        let raw;
        try {
            const info = node_fs_1.default.statSync(release.path);
            if (!info.isFile() || info.size === 0 || info.size > 16 << 20)
                return ordinary("manifest-size");
            raw = node_fs_1.default.readFileSync(release.path);
            if (raw.length !== info.size)
                return ordinary("manifest-changed");
        }
        catch {
            return ordinary("manifest-unreadable");
        }
        if (node_crypto_1.default.createHash("sha256").update(raw).digest("hex") !== release.digest)
            return ordinary("manifest-untrusted");
        let manifest;
        try {
            manifest = JSON.parse(raw.toString("utf8"));
        }
        catch {
            return ordinary("manifest-invalid");
        }
        if (manifest === null || typeof manifest !== "object")
            return ordinary("manifest-invalid");
        if (manifest.release !== opts.ttscVersion || !Array.isArray(manifest.packs))
            return ordinary("release-mismatch");
        const names = manifest.packs.map((pack) => pack !== null && typeof pack === "object" && "name" in pack
            ? pack.name
            : undefined);
        if (names.length === 0 ||
            names.length > 64 ||
            names.some((name) => typeof name !== "string" || !/^[a-z0-9-]{1,80}$/.test(name)))
            return ordinary("pack-selection-unsupported");
        const tuple = launch(helper, ["-tuple", "-go", opts.goBinary], opts.env);
        if (tuple.status !== 0)
            return ordinary("go-tuple-unsupported");
        let reported;
        try {
            reported = JSON.parse(tuple.stdout);
        }
        catch {
            return ordinary("go-tuple-invalid");
        }
        if (!node_util_1.default.isDeepStrictEqual(reported, manifest.tuple))
            return ordinary("go-tuple-mismatch");
        const goVersion = reported !== null &&
            typeof reported === "object" &&
            "goVersion" in reported
            ? reported.goVersion
            : undefined;
        if (typeof goVersion !== "string")
            return ordinary("go-tuple-invalid");
        // The graph is the build's, so it takes the build's artifact flags, which
        // also keep Go away from a repository around the scratch.
        const listed = launch(opts.goBinary, [
            "list",
            ...GoSourceInputs_1.GoSourceInputs.BUILD_FLAGS,
            "-deps",
            "-f",
            "{{.ImportPath}}|{{if .Module}}{{.Module.Path}}|{{if .Module.Replace}}{{.Module.Replace.Version}}{{else}}{{.Module.Version}}{{end}}|{{.Module.Main}}{{else}}std||false{{end}}",
            opts.entry,
        ], opts.env, opts.cwd, 4 << 20);
        if (listed.status !== 0)
            return ordinary("package-graph-unavailable");
        const packages = new Set();
        for (const line of listed.stdout.trimEnd().split(/\r?\n/)) {
            const fields = line.split("|");
            if (fields.length !== 4 ||
                !fields[0] ||
                !fields[1] ||
                (fields[3] !== "true" && fields[3] !== "false"))
                return ordinary("package-graph-invalid");
            const role = fields[1] === "std"
                ? "standard"
                : fields[3] === "true"
                    ? "main"
                    : "dependency";
            const version = role === "standard" ? goVersion : fields[2];
            packages.add([fields[0], fields[1], version, role].join("\0"));
        }
        if (!Array.isArray(manifest.actions))
            return ordinary("manifest-invalid");
        const selected = new Set();
        for (const action of manifest.actions) {
            if (action === null ||
                typeof action !== "object" ||
                !("pack" in action) ||
                !("packagePath" in action) ||
                !("modulePath" in action) ||
                !("moduleVersion" in action) ||
                !("moduleRole" in action))
                return ordinary("manifest-invalid");
            const record = action;
            if (typeof record.pack !== "string" ||
                typeof record.packagePath !== "string" ||
                typeof record.modulePath !== "string" ||
                typeof record.moduleVersion !== "string" ||
                typeof record.moduleRole !== "string")
                return ordinary("manifest-invalid");
            if (packages.has([
                record.packagePath,
                record.modulePath,
                record.moduleVersion,
                record.moduleRole,
            ].join("\0")))
                selected.add(record.pack);
        }
        const matching = names.filter((name) => typeof name === "string" && selected.has(name));
        if (matching.length === 0)
            return ordinary("no-matching-packs");
        if (matching.length > 8)
            return ordinary("pack-selection-unsupported");
        SourceNativeRetirement_1.SourceNativeRetirement.registerSharedRoot(opts.artifactRoot);
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        const result = launch(helper, [
            "-root",
            opts.artifactRoot,
            "-manifest",
            release.path,
            "-manifest-sha256",
            release.digest,
            "-prepare",
            "-packs",
            matching.join(","),
        ], opts.env);
        OwnedSynchronousProcess_1.OwnedSynchronousProcess.checkpoint();
        if (result.status !== 0)
            return ordinary("preparation-failed");
        let receipt;
        try {
            receipt = JSON.parse(result.stdout);
            const storage = receipt?.storage;
            if (receipt === undefined ||
                !Array.isArray(receipt.selectedPacks) ||
                receipt.selectedPacks.length !== matching.length ||
                receipt.selectedPacks.some((name, index) => name !== matching[index]) ||
                !Number.isSafeInteger(receipt.downloadedPacks) ||
                !Number.isSafeInteger(receipt.requests) ||
                !Number.isSafeInteger(receipt.compressedBytes) ||
                !Number.isSafeInteger(receipt.decodedBytes) ||
                [
                    receipt.downloadMillis,
                    receipt.extractMillis,
                    receipt.admissionMillis,
                    receipt.totalMillis,
                ].some((value) => !Number.isSafeInteger(value) || value < 0) ||
                storage === undefined ||
                storage === null ||
                typeof storage !== "object" ||
                [
                    "baseBytes",
                    "overlayBytes",
                    "stagingBytes",
                    "pinnedBytes",
                    "baseFiles",
                    "overlayFiles",
                    "stagingFiles",
                ].some((key) => {
                    const value = storage[key];
                    return !Number.isSafeInteger(value) || value < 0;
                }))
                return ordinary("preparation-receipt-invalid");
        }
        catch {
            return ordinary("preparation-receipt-invalid");
        }
        try {
            SourceBuildCacheLayout_1.SourceBuildCacheLayout.replaceCacheMetadataFile(node_path_1.default.join(opts.artifactRoot, ".last-used"), `${Date.now()}\n`);
        }
        catch {
            // Failed idle metadata cannot invalidate an admitted pack.
        }
        const receiptName = node_crypto_1.default.randomBytes(16).toString("hex");
        let program;
        try {
            program = [
                helper,
                "-root",
                opts.artifactRoot,
                "-manifest",
                release.path,
                "-manifest-sha256",
                release.digest,
                "-receipt-name",
                receiptName,
            ]
                .map(quoteGoArgument)
                .join(" ");
        }
        catch {
            return ordinary("helper-path-unquotable");
        }
        E2ETrace_1.E2ETrace.capabilityResolution("plugin-package-artifacts", {
            pluginName: opts.pluginName,
            selected: true,
            selectedPacksJson: JSON.stringify(receipt.selectedPacks),
            downloadedPacks: receipt.downloadedPacks,
            requests: receipt.requests,
            compressedBytes: receipt.compressedBytes,
            decodedBytes: receipt.decodedBytes,
            downloadMillis: receipt.downloadMillis,
            extractMillis: receipt.extractMillis,
            admissionMillis: receipt.admissionMillis,
            totalMillis: receipt.totalMillis,
            baseBytes: receipt.storage.baseBytes,
            overlayBytes: receipt.storage.overlayBytes,
            stagingBytes: receipt.storage.stagingBytes,
            pinnedBytes: receipt.storage.pinnedBytes,
        });
        if (!opts.quiet)
            process.stderr.write(`ttsc: package artifacts prepared ${receipt.selectedPacks.length} pack(s), ` +
                `${receipt.downloadedPacks} downloaded, ${receipt.compressedBytes} compressed bytes.\n`);
        return {
            env: { ...opts.env, GOCACHEPROG: program },
            reason: "selected",
            artifactRoot: opts.artifactRoot,
            usageReceiptPath: node_path_1.default.join(opts.artifactRoot, "receipts", receiptName),
            receipt,
        };
    }
    SourcePackageArtifacts.prepare = prepare;
    /**
     * Report the completed Go client's bounded local action counters. A missing
     * or malformed optional receipt never changes build success.
     *
     * @evidence contracts/common.md#principled-implementation The Go helper alone counts exact get outcomes and publishes its receipt after close; preparation counts are not substituted for package hits.
     * @evidence contracts/common.md#clear-and-simple-design A single post-build read emits bounded hit/miss diagnostics and removes the one-use receipt.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A missing receipt is reported as unavailable, not as zero misses or complete publisher coverage.
     * @evidence contracts/common.md#meaningful-documentation The comment separates optional observation failure from the completed build result.
     * @evidence contracts/portability.md#os-neutral-implementation Native path and file APIs read the helper's one-use receipt under its selected artifact root.
     * @evidence contracts/performance.md#efficient-algorithms A cold artifact-backed build reads at most one MiB of bounded action IDs once; exact executable hits never enter this path.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each helper process writes a distinct receipt and no prior counters authorize a new build.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Finally removes the owned single receipt after reading or refusal, while the helper and native scope own body pins.
     */
    function reportUsage(selection, pluginName, quiet) {
        if (selection.usageReceiptPath === undefined)
            return;
        const location = selection.usageReceiptPath;
        try {
            const info = node_fs_1.default.statSync(location);
            if (!info.isFile() || info.size > 1 << 20)
                throw new Error("invalid receipt size");
            const value = JSON.parse(node_fs_1.default.readFileSync(location, "utf8"));
            if (value === null || typeof value !== "object")
                throw new Error("invalid receipt value");
            const counts = value;
            for (const name of [
                "gets",
                "baseHits",
                "overlayHits",
                "misses",
                "puts",
                "putBytes",
            ])
                if (!Number.isSafeInteger(counts[name]) || counts[name] < 0)
                    throw new Error("invalid receipt count");
            if (counts.gets !==
                counts.baseHits +
                    counts.overlayHits +
                    counts.misses)
                throw new Error("inconsistent receipt count");
            const actionFields = [
                "baseActionIDs",
                "overlayActionIDs",
                "missActionIDs",
                "putActionIDs",
            ];
            for (const name of actionFields)
                if (!Array.isArray(counts[name]) ||
                    counts[name].length > 4096 ||
                    !counts[name].every((id) => typeof id === "string" && /^[0-9a-f]{64}$/.test(id)))
                    throw new Error("invalid action IDs in receipt");
            if (typeof counts.truncated !== "boolean" ||
                actionFields.reduce((total, name) => total + counts[name].length, 0) > 4096)
                throw new Error("invalid receipt action limit");
            const storage = counts.storage;
            if (storage !== undefined && storage !== null) {
                if (typeof storage !== "object")
                    throw new Error("invalid storage accounting");
                for (const name of [
                    "baseBytes",
                    "overlayBytes",
                    "stagingBytes",
                    "pinnedBytes",
                    "baseFiles",
                    "overlayFiles",
                    "stagingFiles",
                ]) {
                    const value = storage[name];
                    if (!Number.isSafeInteger(value) || value < 0)
                        throw new Error("invalid storage accounting");
                }
            }
            E2ETrace_1.E2ETrace.capabilityResolution("plugin-package-artifact-usage", {
                pluginName,
                gets: counts.gets,
                baseHits: counts.baseHits,
                overlayHits: counts.overlayHits,
                misses: counts.misses,
                puts: counts.puts,
                putBytes: counts.putBytes,
                baseActionIDsJson: JSON.stringify(counts.baseActionIDs),
                missActionIDsJson: JSON.stringify(counts.missActionIDs),
                putActionIDsJson: JSON.stringify(counts.putActionIDs),
                truncated: counts.truncated,
                baseBytes: storage !== null && typeof storage === "object"
                    ? storage.baseBytes
                    : undefined,
                overlayBytes: storage !== null && typeof storage === "object"
                    ? storage.overlayBytes
                    : undefined,
                stagingBytes: storage !== null && typeof storage === "object"
                    ? storage.stagingBytes
                    : undefined,
                pinnedBytes: storage !== null && typeof storage === "object"
                    ? storage.pinnedBytes
                    : undefined,
            });
            if (!quiet)
                process.stderr.write(`ttsc: package artifacts: ${counts.baseHits} publisher hits, ` +
                    `${counts.overlayHits} local hits, ${counts.misses} misses, ${counts.puts} puts.\n`);
        }
        catch {
            if (!quiet)
                process.stderr.write("ttsc: package artifact usage receipt unavailable.\n");
        }
        finally {
            try {
                node_fs_1.default.rmSync(location, { force: true });
            }
            catch { }
        }
    }
    SourcePackageArtifacts.reportUsage = reportUsage;
})(SourcePackageArtifacts || (exports.SourcePackageArtifacts = SourcePackageArtifacts = {}));
function resolveHelper(env) {
    const explicit = SidecarEnvironment_1.SidecarEnvironment.read(env, "TTSC_PACKAGE_ARTIFACT_HELPER");
    if (explicit !== undefined) {
        return node_path_1.default.isAbsolute(explicit) && ordinaryFile(explicit)
            ? explicit
            : null;
    }
    try {
        const location = require.resolve(`@ttsc/${process.platform}-${process.arch}/package.json`);
        const candidate = node_path_1.default.join(node_path_1.default.dirname(location), "bin", process.platform === "win32" ? "ttsc-cache.exe" : "ttsc-cache");
        return ordinaryFile(candidate) ? candidate : null;
    }
    catch {
        return null;
    }
}
function resolveManifest(env) {
    const explicit = SidecarEnvironment_1.SidecarEnvironment.read(env, "TTSC_PACKAGE_ARTIFACT_MANIFEST");
    const expected = SidecarEnvironment_1.SidecarEnvironment.read(env, "TTSC_PACKAGE_ARTIFACT_SHA256");
    if (explicit !== undefined || expected !== undefined) {
        return explicit &&
            node_path_1.default.isAbsolute(explicit) &&
            expected &&
            /^[0-9a-f]{64}$/.test(expected)
            ? { path: explicit, digest: expected }
            : null;
    }
    try {
        const location = require.resolve(`@ttsc/${process.platform}-${process.arch}/package.json`);
        const value = ConfigJsonText_1.ConfigJsonText.parse(node_fs_1.default.readFileSync(location, "utf8"));
        if (value === null ||
            typeof value !== "object" ||
            !("artifactManifestSHA256" in value))
            return null;
        const digest = value
            .artifactManifestSHA256;
        return typeof digest === "string" && /^[0-9a-f]{64}$/.test(digest)
            ? {
                path: node_path_1.default.join(node_path_1.default.dirname(location), "bin", "artifacts", "manifest.json"),
                digest,
            }
            : null;
    }
    catch {
        return null;
    }
}
function ordinaryFile(location) {
    try {
        const info = node_fs_1.default.lstatSync(location);
        return info.isFile() && !info.isSymbolicLink();
    }
    catch {
        return false;
    }
}
function launch(command, args, env, cwd, maxBuffer = 64 << 10) {
    const options = {
        encoding: "utf8",
        env,
        cwd,
        maxBuffer,
        windowsHide: true,
    };
    // A child wait keeps a launcher's termination listeners: an interrupt ends
    // the helper, and then the listeners clean up.
    const result = HeldTerminationSignals_1.HeldTerminationSignals.whileChildRuns(() => OwnedSynchronousProcess_1.OwnedSynchronousProcess.launch(command, args, options) ??
        (0, node_child_process_1.spawnSync)(command, args, options));
    return {
        status: result.status,
        stdout: result.stdout ?? "",
        stderr: result.stderr ?? "",
    };
}
function quoteGoArgument(value) {
    if (!/[\s'"]/.test(value))
        return value;
    if (!value.includes("'"))
        return `'${value}'`;
    if (!value.includes('"'))
        return `"${value}"`;
    throw new Error("Go cache program argument contains both quote forms");
}
//# sourceMappingURL=SourcePackageArtifacts.js.map