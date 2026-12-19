"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemTempOutsideProject = systemTempOutsideProject;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const RuntimeFilesystem_1 = require("../launcher/internal/runtime/RuntimeFilesystem");
const isPathWithin_1 = require("../plugin/internal/source/isPathWithin");
const OwnedSynchronousProcess_1 = require("./OwnedSynchronousProcess");
/**
 * Select an existing system temporary directory outside the current project. An
 * ambient TEMP can be a missing or redirected project path. Resolve both sides
 * before allocation and fall back to an existing platform temp directory. On
 * Windows the account profile still supplies a candidate when USERPROFILE was
 * redirected. A Git worktree or workspace declaration expands a nested
 * project's boundary. The temp path's ancestry also exposes projects outside
 * the invocation directory. An operation that reads several projects can supply
 * their roots together. A temp candidate needs a lossless string spelling.
 *
 * The OS account's home directory, read from the account database rather than
 * from `USERPROFILE` or `HOME`, contains the platform temp directory on
 * Windows, so a marker there does not make the profile a project. The
 * invocation directory bounds placement only when it holds a project marker
 * itself (`invocationRoot`). An unmarked one inside a project is already
 * covered by that project's markers.
 *
 * When no system directory qualifies, the project's private
 * `node_modules/.cache/ttsc/temp` is returned (`installationTemp`), so every
 * owner of private state shares one placement policy instead of failing or
 * turning its state off. The call throws only when that is unavailable too.
 *
 * @evidence contracts/common.md#principled-implementation Both sides are physically resolved. Supplied project roots, a marked invocation directory, their worktree boundaries and project markers along the temp ancestry block placement for every candidate, including the Windows account temp supplied independently of USERPROFILE. Only the OS account home's own markers are exempt. The ignored installation cache is the one project location the #1888 policy admits.
 * @evidence contracts/common.md#clear-and-simple-design One selector serves every owner of private state, with the installation directory as its last candidate. Each caller owns any required mkdir, payload and cleanup below the returned physical path.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The function never creates a missing TEMP. The only directory inside a project it returns is the physically verified private directory below `node_modules`.
 * @evidence contracts/common.md#meaningful-documentation The prose states why ambient TEMP is insufficient, what expands the project boundary, which markers and roots do not, and the installation fallback.
 * @evidence contracts/portability.md#os-neutral-implementation Native realpath expands links and junctions. Candidate paths must round-trip through strings, and a raw POSIX project root can still contribute ancestors representable by a string.
 * @evidence contracts/performance.md#efficient-algorithms Bounded candidate and project ancestry walks use filesystem lookups without enumerating directories or reading manifests. Windows account lookup runs only after the ambient candidates are refused. The account home is resolved once per process.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A changed mount or TEMP setting requires a fresh observation.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Only the installation fallback creates directories, and only after every system candidate was refused. No handle is retained.
 */
function systemTempOutsideProject(projectRoot, additionalProjectRoots = []) {
    for (const candidate of systemTempOutsideProject.candidates(projectRoot, [
        ...additionalProjectRoots,
        ...systemTempOutsideProject.invocationRoot(process.cwd()),
    ]))
        return candidate.directory;
    throw new Error(`ttsc: no existing system temporary directory outside ${projectRoot}`);
}
/**
 * Find verified system temp parents in preference order. Each caller owns
 * allocation and can advance past a parent that refuses its write. The current
 * synchronous task's project roots join those passed by the caller. The
 * project's installation directory comes last, and a deterministic child below
 * it qualifies.
 *
 * @evidence contracts/common.md#principled-implementation Each temp candidate lies outside supplied project roots and marked project ancestry other than the OS account home. A deterministic writable child additionally excludes a selected project anywhere below that tree. The invocation directory joins as a project only when it holds a marker.
 * @evidence contracts/common.md#clear-and-simple-design Candidate and deterministic-child checks share one marker walk. Callers own native alias validation and allocation of child paths.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Missing and excluded system candidates are skipped without writing, and a qualified parent cannot stand in for child qualification. Only the installation directory is created, after every system candidate.
 * @evidence contracts/common.md#meaningful-documentation The comments describe preference order, child ownership, and the shared scope boundary.
 * @evidence contracts/portability.md#os-neutral-implementation Lossless native realpath and path-relative checks establish physical parent identity. Child and marker checks use raw POSIX bytes when a selected project lacks a native string spelling. The account home comes from the OS account database on every platform.
 * @evidence contracts/performance.md#efficient-algorithms Bounded candidate lists and ancestor walks use metadata, without enumeration. Later candidates are observed only on demand. A child check walks its ancestors and reobserves nominated roots.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Each iteration qualifies the current layout independently.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Traversal-local path sets are released when iteration ends. No handle is acquired, and the installation directory persists as ignored project cache.
 */
(function (systemTempOutsideProject) {
    /** Recognize a marker in a native directory listing. */
    function isProjectMarker(name) {
        return PROJECT_MARKERS.includes(process.platform === "win32" ? name.toLowerCase() : name);
    }
    systemTempOutsideProject.isProjectMarker = isProjectMarker;
    /** Yield each verified parent and the spelling supplied by its source. */
    function* candidates(projectRoot, additionalProjectRoots = []) {
        const home = accountHome();
        const roots = new Set();
        for (const input of new Set([
            projectRoot,
            ...additionalProjectRoots,
            ...OwnedSynchronousProcess_1.OwnedSynchronousProcess.additionalProjectRoots(),
        ])) {
            const physical = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(input);
            const raw = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(physical);
            let directory = raw === undefined ? physical : stringAncestor(raw);
            if (raw === undefined && node_path_1.default.dirname(directory) !== directory)
                roots.add(directory);
            for (;;) {
                if (directory !== home &&
                    (node_fs_1.default.existsSync(node_path_1.default.join(directory, ".git")) ||
                        node_fs_1.default.existsSync(node_path_1.default.join(directory, "pnpm-workspace.yaml"))))
                    roots.add(directory);
                const parent = node_path_1.default.dirname(directory);
                if (parent === directory)
                    break;
                directory = parent;
            }
        }
        const seen = new Set();
        for (const candidate of temporaryCandidates()) {
            if (!node_path_1.default.isAbsolute(candidate) || seen.has(candidate))
                continue;
            seen.add(candidate);
            let physical;
            try {
                physical = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(candidate);
                if (physical.includes("\0") || !node_fs_1.default.lstatSync(physical).isDirectory())
                    continue;
            }
            catch {
                continue;
            }
            const inside = [...roots].some((root) => {
                const relative = node_path_1.default.relative(root, physical);
                return (relative === "" ||
                    (!node_path_1.default.isAbsolute(relative) &&
                        relative !== ".." &&
                        !relative.startsWith(`..${node_path_1.default.sep}`)));
            });
            if (inside)
                continue;
            if (!markedAncestry(physical, home))
                yield { spelling: candidate, directory: physical };
        }
        const own = installationTemp(projectRoot);
        if (own !== undefined)
            yield { spelling: own, directory: own };
    }
    systemTempOutsideProject.candidates = candidates;
    /**
     * Return the project's private directory `node_modules/.cache/ttsc/temp`
     * below the nearest physical installation above the project root, creating
     * missing components, or `undefined` when no installation can hold it.
     * Project discovery and file watchers already skip `node_modules`, so it is
     * the one place inside a project that may hold ttsc's private state (#1888).
     * {@link candidates} yields it after every system candidate. A linked,
     * misnamed or non-directory component refuses the location.
     */
    function installationTemp(projectRoot) {
        let directory;
        try {
            directory = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(projectRoot);
        }
        catch {
            return undefined;
        }
        if (directory.includes("\0"))
            return undefined;
        for (;;) {
            const modules = node_path_1.default.join(directory, "node_modules");
            let present = false;
            try {
                present = node_fs_1.default.statSync(modules).isDirectory();
            }
            catch {
                // An absent installation leaves the search to the next ancestor.
            }
            if (present)
                return admitInstallationTemp(modules);
            const parent = node_path_1.default.dirname(directory);
            if (parent === directory)
                return undefined;
            directory = parent;
        }
    }
    systemTempOutsideProject.installationTemp = installationTemp;
    /**
     * Qualify a deterministic writable tree below a selected temp parent. A
     * project may begin inside that parent, so the parent alone is insufficient.
     * The caller checks that the child's existing components do not follow links.
     * A tree inside a project's {@link installationTemp} is private by
     * construction and qualifies.
     */
    function allowsChild(directory, projectRoots) {
        if (withinInstallationTemp(directory))
            return true;
        if (markedAncestry(directory, accountHome()))
            return false;
        for (const root of new Set([
            ...projectRoots,
            ...OwnedSynchronousProcess_1.OwnedSynchronousProcess.additionalProjectRoots(),
        ])) {
            const project = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(root);
            const bytes = RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(project);
            if (bytes !== undefined) {
                const prefix = Buffer.from(directory + node_path_1.default.sep);
                if (bytes.subarray(0, prefix.length).equals(prefix))
                    return false;
            }
            else if (node_path_1.default.dirname(project) !== project &&
                ((0, isPathWithin_1.isPathWithin)(directory, project) || (0, isPathWithin_1.isPathWithin)(project, directory))) {
                return false;
            }
        }
        return true;
    }
    systemTempOutsideProject.allowsChild = allowsChild;
    /**
     * Whether a prospective path lies inside an existing installation's private
     * directory ({@link installationTemp}) whose physical spelling is the path's
     * own, so no component above it is a link. A caller with its own project
     * containment check admits this one private directory inside a project.
     */
    function withinInstallationTemp(directory) {
        for (let current = directory;; current = node_path_1.default.dirname(current)) {
            const owner = node_path_1.default.dirname(node_path_1.default.dirname(node_path_1.default.dirname(current)));
            if (node_path_1.default.basename(current) === "temp" &&
                node_path_1.default.basename(node_path_1.default.dirname(current)) === "ttsc" &&
                node_path_1.default.basename(node_path_1.default.dirname(node_path_1.default.dirname(current))) === ".cache" &&
                isInstallationName(node_path_1.default.basename(owner))) {
                try {
                    return (node_fs_1.default.lstatSync(current).isDirectory() &&
                        RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(current) === current);
                }
                catch {
                    return false;
                }
            }
            if (node_path_1.default.dirname(current) === current)
                return false;
        }
    }
    systemTempOutsideProject.withinInstallationTemp = withinInstallationTemp;
    /**
     * Return the invocation directory as a project root when it holds a project
     * marker, and nothing otherwise. A shell started in the home directory, or
     * any unmarked parent of TEMP, is not a project the operation reads. Callers
     * add it this way wherever the invoking directory bounds private storage.
     */
    function invocationRoot(directory) {
        let physical;
        try {
            physical = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(directory);
        }
        catch {
            return [directory];
        }
        return holdsProjectMarker(physical, RuntimeFilesystem_1.RuntimeFilesystem.rawRealpath(physical))
            ? [directory]
            : [];
    }
    systemTempOutsideProject.invocationRoot = invocationRoot;
    /**
     * Whether a directory lies outside every marked project tree: no project
     * marker at it or an ancestor, except the OS account home's own. A caller
     * with its own candidate order applies the same boundary {@link candidates}
     * applies to every system temp parent.
     */
    function outsideProjectTrees(directory) {
        return !markedAncestry(directory, accountHome());
    }
    systemTempOutsideProject.outsideProjectTrees = outsideProjectTrees;
    /**
     * Report whether a project marker lies at `start` or one of its ancestors,
     * other than at `exempt`, the OS account's home directory, whose markers do
     * not make the profile a project.
     */
    function markedAncestry(start, exempt) {
        for (let directory = start;; directory = node_path_1.default.dirname(directory)) {
            if (directory !== exempt && holdsProjectMarker(directory, undefined))
                return true;
            if (node_path_1.default.dirname(directory) === directory)
                return false;
        }
    }
    systemTempOutsideProject.markedAncestry = markedAncestry;
})(systemTempOutsideProject || (exports.systemTempOutsideProject = systemTempOutsideProject = {}));
/** The components below an installation that form its private directory. */
const INSTALLATION_TEMP = [".cache", "ttsc", "temp"];
/** Whether a native name is `node_modules` under the platform's case rule. */
function isInstallationName(name) {
    return ((process.platform === "win32" ? name.toLowerCase() : name) ===
        "node_modules");
}
/** Create and verify the private directory below one physical installation. */
function admitInstallationTemp(modules) {
    try {
        let current = RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(modules);
        if (current.includes("\0") || !isInstallationName(node_path_1.default.basename(current)))
            return undefined;
        for (const name of INSTALLATION_TEMP) {
            current = node_path_1.default.join(current, name);
            try {
                node_fs_1.default.mkdirSync(current, { mode: name === "temp" ? 0o700 : 0o755 });
            }
            catch (error) {
                if (error.code !== "EEXIST")
                    return undefined;
            }
            if (!node_fs_1.default.lstatSync(current).isDirectory() ||
                RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(current) !== current)
                return undefined;
        }
        return current;
    }
    catch {
        return undefined;
    }
}
/**
 * Whether a directory itself holds a project marker. A POSIX directory without
 * a string spelling is probed through its raw bytes.
 */
function holdsProjectMarker(directory, raw) {
    return PROJECT_MARKERS.some((marker) => node_fs_1.default.existsSync(raw === undefined
        ? node_path_1.default.join(directory, marker)
        : Buffer.concat([raw, Buffer.from("/" + marker)])));
}
let home;
/** The OS account's physical home directory, read once per process. */
function accountHome() {
    if (home === undefined) {
        let value;
        try {
            const lexical = node_os_1.default.userInfo().homedir;
            value = node_path_1.default.isAbsolute(lexical)
                ? RuntimeFilesystem_1.RuntimeFilesystem.realpathWitness(lexical)
                : undefined;
        }
        catch {
            // A process without an accessible account entry exempts no directory.
        }
        home = { value };
    }
    return home.value;
}
/** Find the first POSIX ancestor a string-addressable candidate could share. */
function stringAncestor(raw) {
    // A representable path cannot descend through a raw component. A higher
    // workspace marker can still place it inside the same checkout.
    let bytes = raw;
    for (;;) {
        bytes = bytes.subarray(0, Math.max(1, bytes.lastIndexOf(0x2f)));
        const spelling = bytes.toString();
        if (Buffer.from(spelling).equals(bytes))
            return spelling;
    }
}
function* temporaryCandidates() {
    yield node_os_1.default.tmpdir();
    if (process.platform !== "win32") {
        yield "/tmp";
        return;
    }
    yield node_path_1.default.join(node_os_1.default.homedir(), "AppData", "Local", "Temp");
    try {
        yield node_path_1.default.join(node_os_1.default.userInfo().homedir, "AppData", "Local", "Temp");
    }
    catch {
        // Windows may have no accessible account profile for this process.
    }
}
const PROJECT_MARKERS = [
    ".git",
    "pnpm-workspace.yaml",
    "tsconfig.json",
    "jsconfig.json",
    "package.json",
    "go.mod",
    "go.work",
];
//# sourceMappingURL=systemTempOutsideProject.js.map