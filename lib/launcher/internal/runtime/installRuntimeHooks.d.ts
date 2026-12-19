import type { RuntimeHookOptions } from "./RuntimeHookOptions";
/**
 * Install the source-loading hooks on the current (main) thread. Idempotent:
 * the preload on `NODE_OPTIONS` installs them in the entry process and in every
 * child process the program spawns, and `ttsc/register` may install them again
 * in a process that already has them.
 *
 * Prepared entries use their owner's build, including its selected transform
 * plugins, under source URLs so `__dirname`/`import.meta.url` keep source-tree
 * coordinates. Callback-prepared and direct prebuilt entry admission are
 * distinct from dependency builds and orphan recovery; this installer does not
 * certify that every dynamically loaded module has passed an entry type-check
 * gate. Three load paths:
 *
 * 1. A `.ts` belonging to the entry project: serve the pre-built emitted JS
 *    (transform plugins already applied) under the producer's captured physical
 *    source-to-written-output ownership.
 * 2. Any other raw `.ts` dependency (a published or workspace package that ships
 *    source): build its own owning `tsconfig.json` once via `runBuild` and
 *    serve the emit. A real build (not a type-strip) is required because Node's
 *    type-stripping cannot do cross-file type-only elision; a value-shaped
 *    import of a type+namespace merge survives stripping and dangles at run
 *    time.
 * 3. No owning tsconfig: use an isolated tsgo emit in the runtime module format,
 *    lowering standard decorators and CommonJS imports/exports. Type stripping
 *    remains recovery when no compiler emit is available.
 *
 * The hooks are synchronous and run on the main thread (not a loader worker):
 * that is what lets a CommonJS `require("./x")` chain reach them and what makes
 * `require.resolve(..., { paths })` inside `runBuild`'s plugin loader behave.
 *
 * Both graphs go through `registerHooks`, the supported customization API. A
 * CommonJS module an ESM `import` reaches may need an ESM facade that loads it
 * through the CommonJS loader (`commonJsImportFacade`): handed to the ESM
 * loader with source, the module's own `require()` bypasses the hooks on some
 * releases, so a nested `require("./x.js")` backed only by `x.ts` failed there.
 * Capability and entry predicates also admit direct CommonJS source lanes. One
 * reach the API lacks on some releases is `require.resolve`, which is probed
 * before installation. Served CommonJS bodies receive an owned require function
 * whose resolve member applies the same source policy on those releases. Its
 * shared extension registry preserves live registrations. Installation also
 * advertises missing CommonJS source extensions in the process registry because
 * ecosystem tools inspect it before resolution; existing handlers remain intact
 * and foreign resolver methods are never replaced.
 *
 * Direct descriptor evaluation records user preloads after hook installation.
 * Only the generated CommonJS output sibling takes Node's native resolve/load
 * path; its synchronous bootstrap suspends recording of implementation imports.
 * This does not certify startup inputs read before the hooks were installed.
 *
 * @evidence contracts/common.md#principled-implementation Resolution preserves successful Node decisions, rescues source spellings only after documented resolution fails, and serves only outputs whose ownership index names the exact source. CommonJS facades delegate native evaluation and project detected own named exports under the selected namespace capability; an owned module-local require supplies source resolution when native require.resolve bypasses public hooks.
 * @evidence contracts/common.md#clear-and-simple-design One synchronous hook owner coordinates source selection, emission ownership and descriptor observation; the entry, owning-project and orphan lanes remain explicit because they have distinct compilation premises. Private helpers carry those policies without a second foreign-resolver layer.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Public registerHooks handles resolution and loading; installation adds missing public extension entries with Node's own JavaScript handler while preserving every existing handler and resolver method. Source-extension recovery implements emitted-to-source spelling under the runtime contract, and module-local require adaptation addresses the probed public-hook difference without replacing Node methods.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs describe the three serving lanes, compile gates, source identity, capability-based local adaptation and extension-registry ownership; helper comments state ownership and failure effects with descriptive prose separated from tags.
 * @evidence contracts/portability.md#os-neutral-implementation Node URL conversion, native filesystem paths and physical resolution preserve OS spelling boundaries. Actual public-hook probes select runtime capabilities, native emit uses executable arguments without shell interpolation, and unresolved filesystem observation refuses reusable descriptor proof.
 * @evidence contracts/performance.md#efficient-algorithms Source ownership indexes replace repeated whole-emit scans with indexed source/native-identity queries. On runtimes whose require.resolve consults public hooks and whose loader keeps native require, CommonJS JavaScript loads pass through without reading, parsing or rewriting source, and CommonJS TypeScript loads omit CommonJsRuntimeSource.prepare. Export discovery processes source/emit bytes, reexport edges, native resolution and Set/name unions under traversal-local seen sets; separate roots can repeat traversal. Config-chain validation reads discovered inputs and shares ancestor metadata inspections within each before/after batch. Compiler identity brackets and streams executable bytes on valid lookups, refusing failed observations. Native build/name-scan/orphan paths add compilation, path/metadata/IO cost; recursive graphs remain subject to stack limits.
 * @evidence contracts/performance.md#reuse-equivalent-work Entry emits and dependency generations are shared within the current run; project/root keys include the same captured plugin policy compilation consumes, root keys also include source bytes, and orphan keys include source bytes, format, lowering policy and content-proven compiler identity. Nearest-config selection revalidates candidate existence. Descriptor candidate observation shares ancestor lstat queries and symlink-ancestor observations only within one synchronous resolution window and discards them on return; subsequent resolutions observe every candidate afresh. Project and failed-build memos still use a helper-instance module-evaluation snapshot and do not certify arbitrary mid-run config or dependency edits.
 * @evidence contracts/performance.md#bound-retention-and-release-resources This installed helper retains hooks, callback and memoized module roles/builds, growing with distinct projects, roots and export scans without an eviction cap. Synchronous isolated output/publication staging paths attempt cleanup; failed native removal can propagate or add a causal cleanup error rather than certify release. WeakMap indexes do not independently retain their build keys. Node module caches and cross-process generations have their separate retention owners.
 */
export declare function installRuntimeHooks(options?: RuntimeHookOptions): void;
/**
 * Entry points of the runtime that run without installing its hooks.
 *
 * @evidence contracts/common.md#principled-implementation The worker reaches the same project build the hooks reach, under the same per-process selection.
 * @evidence contracts/common.md#clear-and-simple-design One member exposes the existing build; nothing is duplicated.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No separate build path exists for workers.
 * @evidence contracts/common.md#meaningful-documentation The member states its caller.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The namespace delegates every native operation.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The namespace delegates its work.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work The delegated build owns reuse.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The delegated build owns its resources.
 */
export declare namespace installRuntimeHooks {
    /**
     * Build `tsconfig`'s project as a dependency of the current run, exactly as a
     * module of it reaching the project would. The dependency prebuild worker
     * calls this.
     */
    function prebuild(tsconfig: string): void;
    /**
     * Store the builds the last {@link prebuild} produced or adopted, so a later
     * run restores them instead of adopting a parked build again. A build the
     * worker is stopped before storing stays with the run owner, which parks it.
     */
    function publishPrebuilt(): Promise<void>;
}
