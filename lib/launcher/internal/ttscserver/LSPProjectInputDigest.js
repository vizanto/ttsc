"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LSPProjectInputDigest = void 0;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const createProjectInputPathIdentityContext_1 = require("../../../internal/pathIdentity/createProjectInputPathIdentityContext");
const resolveProjectInputPath_1 = require("../../../internal/pathIdentity/resolveProjectInputPath");
const RuntimeFilesystem_1 = require("../runtime/RuntimeFilesystem");
/**
 * Content fingerprints of the files and directories whose change forces the
 * language server to reselect plugins.
 *
 * `ttscserver` resolves its plugin selection before the Go LSP host starts and
 * hands both the selection and these fingerprints to the host, which recomputes
 * them to notice a change that landed in between. The two sides must therefore
 * use compatible byte framing. The Windows parity test in `internal/lspserver`
 * checks one existing directory and one missing descendant; it does not
 * establish agreement for every native entry or failure state.
 *
 * @evidence contracts/common.md#principled-implementation Domain-framed content, link and topology records encode the same selection distinctions as the Go validator; physical directory identity is distinct from leaf-link identity and ordinary child content.
 * @evidence contracts/common.md#clear-and-simple-design JavaScript capture and validation share these digest helpers; the Go peer independently implements the startup framing and must remain compatible.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Unavailable reads and non-file entries use declared protocol markers; a missing marker can also represent a read failure and is not proof of absence. Native readers remain supported APIs without foreign replacement.
 * @evidence contracts/common.md#meaningful-documentation Namespace and helper comments explain cross-host framing, raw-byte preservation and leaf identity, with separated public tags and member paragraphs following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Windows native paths use the shared identity resolver; POSIX reads preserve raw path and link-target bytes, and neither branch infers filesystem case from an OS label.
 *
 * @evidenceExclude contracts/performance.md#efficient-algorithms This namespace groups digest operations but chooses no computation itself; its functions acknowledge their own traversal and allocation costs.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The namespace retains no digest or validity state; each function supplies the current observation its caller needs.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The namespace owns no stored baseline, handle or running task; capture and session owners control returned observations.
 */
var LSPProjectInputDigest;
(function (LSPProjectInputDigest) {
    /**
     * Digest of a directory's immediate topology: each child's name, kind, and
     * link target, resolved through the directory's physical identity. Content of
     * the children is not part of it.
     *
     * @evidence contracts/common.md#principled-implementation The frame combines the available directory identity and sorted immediate name/kind/link-target observations; ordinary child content is excluded. These sequential native reads are not an atomic topology snapshot.
     * @evidence contracts/common.md#clear-and-simple-design Physical identity and immediate topology have separate private readers and combine at one documented protocol boundary.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Any failed directory listing uses the missing topology marker, without certifying absence or distinguishing permission failure; unreadable link targets have a separate marker and supported filesystem APIs remain unchanged.
     * @evidence contracts/common.md#meaningful-documentation The native paragraph states exactly which entry facts count and excludes child contents, with separated tags following the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Windows uses native resolved spelling; POSIX passes raw physical bytes through topology enumeration, preserving backslashes and non-UTF-8 names rather than converting them into protocol separators.
     * @evidence contracts/performance.md#efficient-algorithms Native identity setup includes path probes, ancestor spelling work and a possible Windows capability query. For E immediate entries, sorting makes O(E log E) byte comparisons whose cost depends on compared name/target lengths; record buffers, sorting references and concatenated framing coexist, with hashing proportional to framed bytes. Child trees are not recursively scanned.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each reading is a freshness observation; sharing prior topology would need an independent change witness which this digest boundary does not own.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Supported synchronous APIs own their native handles; this helper retains no cross-call state or running task. Its identity context and entry/framing buffers live through the call without an independent byte ceiling.
     */
    function lspProjectInputReloadDirectoryDigest(location) {
        const identities = (0, createProjectInputPathIdentityContext_1.createProjectInputPathIdentityContext)();
        const identity = lspProjectInputPhysicalPathIdentity(location, identities);
        return (0, node_crypto_1.createHash)("sha256")
            .update(Buffer.concat([
            Buffer.from("directory\0"),
            identity,
            Buffer.from([0]),
            Buffer.from(lspProjectInputDirectoryTopologyDigest(process.platform === "win32"
                ? identities.resolve(location).path
                : identity)),
        ]))
            .digest("hex");
    }
    LSPProjectInputDigest.lspProjectInputReloadDirectoryDigest = lspProjectInputReloadDirectoryDigest;
    function lspProjectInputPhysicalPathIdentity(location, identities) {
        if (process.platform === "win32") {
            return Buffer.from(identities.resolve(location).path.replaceAll("\\", "/"), "utf8");
        }
        let existing = node_path_1.default.resolve(location);
        const missing = [];
        while (true) {
            try {
                const realpath = node_fs_1.default.realpathSync.native ?? node_fs_1.default.realpathSync;
                const physical = realpath(Buffer.from(existing), {
                    encoding: "buffer",
                });
                const segments = [physical];
                for (let index = missing.length - 1; index >= 0; index--) {
                    if (index !== missing.length - 1 || physical.at(-1) !== 0x2f)
                        segments.push(Buffer.from("/"));
                    segments.push(missing[index]);
                }
                return Buffer.concat(segments);
            }
            catch (error) {
                if (error instanceof Error &&
                    "code" in error &&
                    error.code !== "ENOENT" &&
                    error.code !== "ENOTDIR") {
                    throw error;
                }
                const parent = node_path_1.default.dirname(existing);
                if (parent === existing)
                    return Buffer.from(existing);
                missing.push(Buffer.from(node_path_1.default.basename(existing)));
                existing = parent;
            }
        }
    }
    function lspProjectInputDirectoryTopologyDigest(location) {
        const entries = [];
        try {
            if (process.platform === "win32") {
                const directory = typeof location === "string" ? location : location.toString("utf8");
                for (const entry of node_fs_1.default.readdirSync(directory, {
                    withFileTypes: true,
                })) {
                    let target = Buffer.alloc(0);
                    if (entry.isSymbolicLink()) {
                        try {
                            target = Buffer.from(node_fs_1.default.readlinkSync(node_path_1.default.join(directory, entry.name)), "utf8");
                        }
                        catch {
                            target = Buffer.from("<unreadable>");
                        }
                    }
                    entries.push(lspProjectInputDirectoryRecord(Buffer.from(entry.name), entry, target));
                }
            }
            else {
                for (const entry of node_fs_1.default.readdirSync(location, {
                    encoding: "buffer",
                    withFileTypes: true,
                })) {
                    let target = Buffer.alloc(0);
                    if (entry.isSymbolicLink()) {
                        try {
                            target = node_fs_1.default.readlinkSync(Buffer.concat([
                                Buffer.isBuffer(location) ? location : Buffer.from(location),
                                Buffer.from(node_path_1.default.sep),
                                entry.name,
                            ]), { encoding: "buffer" });
                        }
                        catch {
                            target = Buffer.from("<unreadable>");
                        }
                    }
                    entries.push(lspProjectInputDirectoryRecord(entry.name, entry, target));
                }
            }
        }
        catch {
            return (0, node_crypto_1.createHash)("sha256").update("missing\0").digest("hex");
        }
        entries.sort(Buffer.compare);
        const serialized = Buffer.concat(entries.flatMap((entry, index) => index === 0 ? [entry] : [Buffer.from([0]), entry]));
        return (0, node_crypto_1.createHash)("sha256").update(serialized).digest("hex");
    }
    function lspProjectInputDirectoryRecord(name, entry, target) {
        const kind = entry.isDirectory()
            ? "directory"
            : entry.isFile()
                ? "file"
                : entry.isSymbolicLink()
                    ? "symlink"
                    : "other";
        return Buffer.concat([name, Buffer.from("\0" + kind + "\0"), target]);
    }
    /**
     * Digest of the available observations of one entry. A symlink frame combines
     * its raw target and any reached regular-file content. Other targets and
     * failed reads use markers. Regular files hash their bytes, while
     * classification or regular-file read failure hashes the stable `missing`
     * marker. Other entry kinds hash as `other`. The reads are sequential and do
     * not pin the entry against change.
     *
     * @evidence contracts/common.md#principled-implementation File, symlink and other frames distinguish available entry observations; a symlink includes the observed target and reached bytes. Unavailable observations collapse into markers, so unchanged digests do not prove native state was unchanged.
     * @evidence contracts/common.md#clear-and-simple-design One lstat-driven dispatch owns entry-kind framing and keeps dangling or unreadable symlink content distinct from a missing link itself.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Fixed markers encode the native wire contract's unavailable states; the function reads actual entries rather than replacing content with expected diagnostics or test values.
     * @evidence contracts/common.md#meaningful-documentation Native prose documents each entry kind and the two symlink inputs, with tags separated according to the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Native lstat, readlink and readFile preserve host link semantics; Buffer target reads retain POSIX raw bytes while Windows supplies the native target representation consumed by the Go peer.
     * @evidence contracts/performance.md#efficient-algorithms One entry classification and at most one link-target read, followed stat, and guarded file read produce the digest. Hashing and framing scale with target and reached file bytes. No unrelated files are enumerated.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work This produces a current observation, not a cached selection; a prior digest cannot be reused without separately proving the file and link remained unchanged.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Supported synchronous APIs own their handles; this helper retains only local content/framing buffers during the call and returns digest text. It owns no cross-call history, persistent handle or running task.
     */
    function lspProjectInputFileDigest(location) {
        try {
            const info = node_fs_1.default.lstatSync(location);
            if (info.isSymbolicLink()) {
                let target = Buffer.from("<unreadable>");
                try {
                    target = node_fs_1.default.readlinkSync(location, {
                        encoding: "buffer",
                    });
                }
                catch {
                    // Preserve the same explicit unreadable state as the Go validator.
                }
                let content = Buffer.from("missing\0");
                try {
                    if (node_fs_1.default.statSync(location).isFile()) {
                        const bytes = RuntimeFilesystem_1.RuntimeFilesystem.readObservedRegularFile(location);
                        if (bytes !== undefined)
                            content = Buffer.concat([Buffer.from("file\0"), bytes]);
                    }
                }
                catch {
                    // A dangling or unreadable target remains part of the symlink state.
                }
                return (0, node_crypto_1.createHash)("sha256")
                    .update(Buffer.concat([
                    Buffer.from("symlink\0"),
                    target,
                    Buffer.from([0]),
                    content,
                ]))
                    .digest("hex");
            }
            if (info.isFile()) {
                const bytes = RuntimeFilesystem_1.RuntimeFilesystem.readObservedRegularFile(location);
                if (bytes !== undefined)
                    return (0, node_crypto_1.createHash)("sha256")
                        .update("file\0")
                        .update(bytes)
                        .digest("hex");
                return (0, node_crypto_1.createHash)("sha256").update("missing\0").digest("hex");
            }
            return (0, node_crypto_1.createHash)("sha256").update("other\0").digest("hex");
        }
        catch {
            return (0, node_crypto_1.createHash)("sha256").update("missing\0").digest("hex");
        }
    }
    LSPProjectInputDigest.lspProjectInputFileDigest = lspProjectInputFileDigest;
    /**
     * Physical path of a location whose leaf may not exist yet.
     *
     * Both ends go through the shared spelling rule rather than `path.resolve`
     * alone. Windows hands back extended-length paths from a native realpath, and
     * a record written as `\?\C:\project` never matches a lookup for `C:\project`
     * even though one file is meant — the split identity every other consumer on
     * this branch was taught to avoid.
     */
    function realLSPProjectInputPath(location) {
        const absolute = (0, resolveProjectInputPath_1.resolveProjectInputPath)(location);
        let probe = absolute;
        const suffix = [];
        for (;;) {
            try {
                const resolved = (0, resolveProjectInputPath_1.resolveProjectInputPath)(node_fs_1.default.realpathSync.native(probe));
                return node_path_1.default.join(resolved, ...suffix.reverse());
            }
            catch {
                const parent = node_path_1.default.dirname(probe);
                if (parent === probe)
                    return node_path_1.default.normalize(absolute);
                suffix.push(node_path_1.default.basename(probe));
                probe = parent;
            }
        }
    }
    /**
     * Best-effort resolved spelling of an entry's parent joined with its own
     * basename, preserving the leaf link rather than resolving its target. Failed
     * parent probes retain unresolved suffixes; if every probe fails, the
     * normalized lexical spelling is returned. This does not pin identity.
     *
     * @evidence contracts/common.md#principled-implementation Resolving available parent ancestors and reattaching the basename preserves the leaf coordinate used by exact reload-file fingerprints. Failed resolution falls back to lexical spelling rather than certifying a physical identity.
     * @evidence contracts/common.md#clear-and-simple-design Parent canonicalization stays with one private resolver; this public adapter expresses the leaf-preserving operation in one native join.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts All failed realpath probes are treated as unresolved, including failures other than absence. Suffixes remain beneath a resolved ancestor, or the normalized original path is returned when no ancestor resolves.
     * @evidence contracts/common.md#meaningful-documentation The native paragraph explains why the leaf differs from its ancestors, and separated tags follow the documentation skill.
     * @evidence contracts/portability.md#os-neutral-implementation Shared native spelling normalization handles extended Windows paths while native dirname/basename/join preserve POSIX names; no unconditional case folding is used.
     * @evidence contracts/performance.md#efficient-algorithms The ancestor walk makes one native realpath probe per visited parent until success or root. Repeated dirname/basename/path normalization and the final join depend on path text lengths; retained suffix strings and joined spelling are local, with no directory traversal.
     *
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Ancestor aliases may retarget between captures, so this current resolver owns no reusable validity proof or persistent canonicalization cache.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Only local path components are retained through the synchronous walk; no handle or cross-call path history survives.
     */
    function realLSPProjectInputEntryPath(location) {
        const absolute = (0, resolveProjectInputPath_1.resolveProjectInputPath)(location);
        return node_path_1.default.join(realLSPProjectInputPath(node_path_1.default.dirname(absolute)), node_path_1.default.basename(absolute));
    }
    LSPProjectInputDigest.realLSPProjectInputEntryPath = realLSPProjectInputEntryPath;
})(LSPProjectInputDigest || (exports.LSPProjectInputDigest = LSPProjectInputDigest = {}));
//# sourceMappingURL=LSPProjectInputDigest.js.map