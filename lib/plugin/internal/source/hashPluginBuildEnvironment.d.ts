import { PluginBuildEnvironmentWitness } from "./PluginBuildEnvironmentWitness";
import { PluginContentIdentities } from "./PluginContentIdentities";
import type { SourceBuildFilesystemOperations } from "./SourceBuildFilesystemOperations";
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
export declare function hashPluginBuildEnvironment(hash: {
    update(data: string): unknown;
}, goBinary: string | undefined, directory: string, env: NodeJS.ProcessEnv, filesystem: SourceBuildFilesystemOperations, witness?: PluginBuildEnvironmentWitness.Record, identities?: PluginContentIdentities.Store, projectRoot?: string): boolean;
