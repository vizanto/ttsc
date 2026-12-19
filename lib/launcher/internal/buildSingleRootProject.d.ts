import type { RuntimeBuildCache } from "../../compiler/internal/build/RuntimeBuildCache";
import { readProjectConfig } from "../../compiler/internal/project/readProjectConfig";
import type { TtscBuildResult } from "../../structures/internal/TtscBuildResult";
import type { TtscCommonOptions } from "../../structures/internal/TtscCommonOptions";
/**
 * Compile one TypeScript root that its owning project's file set does not
 * contain, with every compiler option of that project.
 *
 * `ttsc` selects a _file set_: a project whose `include` is `src` must emit
 * only `src` into `outDir`, and a `clear.ts`, a `build/release.ts`, or a
 * `lint.config.ts` beside the tsconfig has no business in `lib`. `ttsx` needs
 * that project's compiler options for a file it runs, not its file list. Those
 * two requirements are not in conflict, but the whole-project build cannot
 * satisfy the second, so such a root is compiled here through a project that
 * inherits every option and declares only the root. Two lanes need it: the
 * launcher's entry when the project build did not emit it, and a TypeScript
 * file the running program reaches that no build compiled.
 *
 * TypeScript 7.1 can hold the overlay beside the real config in memory.
 * `buildSingleRootInMemory` takes that route first. The command-line fallback
 * needs a config file to combine an exact file list with project options. For a
 * checked root it uses a cache below the owning config directory whose
 * intervening directories add no dependency installations. When that layout is
 * unavailable, the project compiler can read the wrapper through a VFS view
 * beside the original config on its plugin-free snapshot route. Other compilers
 * use a private mirror of the original dependency search. The emit-only lane
 * uses its private output directory. Inherited `${configDir}` compiler paths
 * retain their owner, and the temporary file is created exclusively and removed
 * after the build.
 *
 * `rootDir` is the root of the source's volume. The layout of this emit is
 * private, so `rootDir` decides nothing here but whether a file of the program
 * fits under it, and every narrower choice fails some program: the inherited
 * `rootDir` (`src`) does not contain the root, and a root that imports a
 * sibling package's source reaches outside any ancestor it shares with the
 * project. A file outside `rootDir` is TS6059 in a checked build and, in an
 * emit-only one, an output written beside the user's `.ts`. The caller finds
 * the output through `EmitOwnershipIndex` against the returned `rootDir`, so
 * the width costs nothing in precision. A `--rootDir` forwarded on the command
 * line still wins, as it does in every build, and the returned `rootDir` is
 * then that one.
 *
 * `composite` is switched off. It exists for `tsc -b`, whose project graph
 * needs every file listed, and inherited here it would reject each import of
 * the root with TS6307, since only the root is listed. Declarations go with it:
 * nothing at run time reads them, and an inherited `declarationMap` would
 * otherwise fail with TS5069 once `composite` no longer implies `declaration`.
 * An emit-only build also switches `noEmitOnError` off, since it fails only on
 * an empty output and an inherited `noEmitOnError` would turn any diagnostic
 * into one.
 *
 * @returns The project, effective `rootDir` and compiler-owned source
 *   provenance for actual written outputs. Missing provenance is not
 *   synthesized from maps.
 * @throws When the build fails. A checked build fails on any diagnostic; an
 *   emit-only build fails only when it produced no JavaScript at all.
 * @evidence contracts/common.md#principled-implementation The in-memory API route is tried first and owns its own admission. The transient extends overlay keeps configDir-sensitive anchors and starts its type search below the owning directory, through the plugin-free native VFS, or through a private mirror of the original ancestor dependencies. Effective rootDir is returned for output ownership rather than inferred from emitted filenames.
 * @evidence contracts/common.md#clear-and-simple-design This boundary selects the in-memory route when it is available and otherwise owns single-root overlay construction and cleanup, delegates project parsing/building, and isolates writable-directory diagnostics in a private helper.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Private emit layout, disabled declaration/composite products and checked versus installed-package diagnostics are runtime contract distinctions, not source patches or tests-only compiler modes.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain the in-memory route and when it is unavailable, overlay placement, wide rootDir, diagnostics and cleanup, while separately documented input members preserve their ownership facts.
 * @evidence contracts/portability.md#os-neutral-implementation Shared filesystem identity selects the source volume from resolved native identity when available and retained spelling otherwise. Normal overlay placement compares a physical cache path against the physically resolved config directory. A dependency mirror retains the original alias when its target has non-UTF-8 bytes. Overlay JSON converts only native separators, preserving literal POSIX backslashes. Exclusive creation refuses occupied names, and explicit compiler paths avoid shell interpolation.
 * @evidence contracts/performance.md#efficient-algorithms An admitted in-memory build uses one API session. The command-line route parses the original chain and restates the path options before parsing its overlay. The mirror checks original and candidate ancestry for dependency directories, then allocates one directory and at most one dependency link per original ancestor. Identity, serialization, effective-options preparation and compilation contribute path/input/output byte costs.
 * @evidence contracts/performance.md#reuse-equivalent-work One effective-options reader for this overlay and exact forwarded tokens is shared by runtime lowering, emit classification and rootDir selection, avoiding duplicate response-file compiler queries. Callers own sharing of completed build generations.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Exclusive open establishes ownership of one transient tsconfig and descriptor. The descriptor is closed before parsing. Failure and final cleanup attempt to retire the acquired overlay or its owning private mirror and links, including on partial mirror creation. Cleanup errors can leave those artifacts; the caller owns emit storage and delegated build lifetimes.
 */
export declare function buildSingleRootProject(props: {
    /** The root, in the physical spelling the runtime loads it by. */
    source: string;
    /** The owning `tsconfig.json`, whose options the root inherits. */
    tsconfig: string;
    /** Directory the build runs in. */
    projectRoot: string;
    /** Directory-safe token, unique per concurrent build of one tsconfig. */
    key: string;
    /** Where the JavaScript goes. The directory must be private to this build. */
    emitDir: string;
    /**
     * Whether diagnostics stop the build. A root of the user's program is
     * checked; a root inside an installed package is emit-only, matching the
     * policy for every other file of that package.
     */
    checked: boolean;
    /** Names the root in a failure: `entry` for the launcher's own entry. */
    role: "entry" | "root";
    /** Build options forwarded to `runBuild`. */
    options?: TtscCommonOptions & {
        cacheDir?: string;
    };
    /**
     * The runtime build store that keeps a checked build, with the run that asks.
     * The build is then looked up and published as the project build is; its
     * single-root config is kept for the next run (`keepConfig`). Without it, or
     * where that config cannot be kept, nothing is stored.
     */
    runtime?: {
        /** The runtime build store. */
        directory: string;
        /** Current directory qualification for a system store. */
        canChange?: (directory: string) => boolean;
        /** The run directory of the asking run. */
        runDir: string;
        /** Takes a fresh build's publication, which the caller steps. */
        defer?: (publication: RuntimeBuildCache.Publication) => void;
        /**
         * Instead of `defer`, the run directory whose owner parks a fresh build
         * when the run ends.
         */
        parkIn?: string;
    };
}): {
    /** Parsed overlay project whose compiler options governed this build. */
    project: ReturnType<typeof readProjectConfig>;
    /** Effective native layout root, including any forwarded rootDir override. */
    rootDir: string;
    /** Actual written output to compile-time source ledger; absent means unknown. */
    emittedSources?: TtscBuildResult["emittedSources"];
    /** Actual output-specific proof refusal context, independent of diagnostics. */
    emittedSourceProofFailures?: TtscBuildResult["emittedSourceProofFailures"];
    /** Whether the outputs are served from one bundle of a stored build. */
    bundledOutputs?: true;
};
