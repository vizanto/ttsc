import type { ITtscBuildContributor } from "./ITtscBuildContributor";
import { PluginBuildEnvironmentWitness } from "./PluginBuildEnvironmentWitness";
import { PluginContentIdentities } from "./PluginContentIdentities";
import type { SourceBuildFilesystemOperations } from "./SourceBuildFilesystemOperations";
import type { SourcePluginWorkspace } from "./SourcePluginWorkspace";
/**
 * Compute a 32-character lowercase key from a plugin build's SHA-256 digest.
 *
 * The key covers ttsc/tsgo versions, platform, entry package, Go compiler
 * identity, Go build environment variables, overlay module sources, plugin
 * source files, the local directories outside the module that its `go.mod`
 * replaces modules with (`pluginModuleReplaceDirectories`), and contributor
 * source files. An optional required package-ownership population also frames
 * the key, separating binaries admitted by the matching cold producer from
 * legacy artifacts; requests without that authority retain their existing key.
 * Contributors are sorted by name; unique names remove input order dependence,
 * while equal-name rows retain the sort's input order.
 *
 * Each source directory enters the key as its digest (`pluginSourceDigest`),
 * which the transform envelope reports, with the environment below, as the
 * state of directories selected by the loader's report policy. Supplied memo
 * values are trusted producer readings, not revalidated content observations.
 * `sourceDigests` carries the digests one load already took: every build of the
 * load keys on one reading of each directory, and the load reports those
 * readings. The environment enters as the digest of
 * `hashPluginBuildEnvironment`, the rule that reported state takes it from too,
 * and `environmentDigests` carries the digest of each build directory's, so the
 * load reports it without a second `go env` run. With `environmentWitnesses`, a
 * reading the load already took for the same directory, such as package
 * selection's, keys the build too, and its witness joins the build's.
 *
 * The `ttsc cache` CLI and plugin build pipeline share this key computation.
 *
 * @evidence contracts/common.md#principled-implementation The key frames versions, platform, entry, environment and labeled source digests; sorted overlays/contributors and required package ownership remove irrelevant order while local replacements remain actual compiler inputs.
 * @evidence contracts/common.md#clear-and-simple-design Source identity and toolchain serialization are delegated to their shared owners; optional maps carry one load's readings instead of adding an independent cache policy.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts All contributors and local module replacements participate; filesystem injection is an explicit byte-reading boundary rather than foreign monkey patching.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain input coverage and the provenance of reported digests; documented optional output maps have blank separation between members.
 * @evidence contracts/portability.md#os-neutral-implementation Native roots are resolved with Node path APIs and executable resolution; platform/architecture intentionally distinguish incompatible binary artifacts.
 * @evidence contracts/performance.md#efficient-algorithms Source digest misses enumerate/sort paths and read individual files in full, not bounded streaming chunks. Overlay/contributor ordering compares path/name text; replacement discovery can read a manifest/run Go and native containment queries. Toolchain/env hashing delegates native metadata/probes/full bytes and memo checks without an unmeasured dominant-cost ranking; JSON framing processes all version/entry/label/digest text.
 * @evidence contracts/performance.md#reuse-equivalent-work Caller-owned sourceDigests share supplied absolute-directory readings across roles without independently verifying their provenance/currentness. A supplied record store lets a new process reuse a directory, SDK or executable digest only while its separable metadata signature matches the recorded one (#1722), so unchanged inputs are not re-read per process. EnvironmentDigests receives this call's selected environment identity so reporting can avoid another probe. A same-directory reading of the same load, with its witness, replaces a second environment probe; the witness then joins this build's, which the build compares after it ran, and a non-default byte adapter never shares. Reuse inherits the selected population and metadata/producer premises.
 *
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Output maps belong to the enclosing load; this operation retains no handles or process-wide records itself.
 */
export declare function computeCacheKey(inputs: {
    contributors?: readonly ITtscBuildContributor[];
    dir: string;
    entry: string;
    env?: NodeJS.ProcessEnv;
    /** Required package ownership, admitted by the matching cold producer. */
    packageOwnership?: readonly {
        entry: string;
        kind: "executable" | "linked";
    }[];
    /**
     * Digests of the environment each build directory is keyed on
     * (`pluginBuildEnvironment`), filled with this build's, so the load reports
     * its plugin sources' states without reading the environment again.
     */
    environmentDigests?: Map<string, string>;
    /**
     * Witness of each reading in `environmentDigests` this load took, by
     * directory. A digest with its witness stands for this call's own reading:
     * the key takes it instead of running Go again and copies the witness into
     * `environmentWitness`. Filled with this call's reading when it takes one.
     */
    environmentWitnesses?: Map<string, PluginBuildEnvironmentWitness.Record>;
    /**
     * Receives selected native toolchain dependencies from the environment reader
     * for later comparison under its metadata-distinguishability premise; it is
     * not detection of arbitrary unreported tool/launcher reads.
     */
    environmentWitness?: PluginBuildEnvironmentWitness.Record;
    /** Byte adapter for delegated SDK identity; plugin source digests use fs. */
    filesystem?: Partial<SourceBuildFilesystemOperations>;
    goBinary?: string;
    goModReader?: SourcePluginWorkspace.GoModReader;
    /**
     * Record store that proves unchanged sources, overlays, contributors, GOROOT
     * and executables from metadata in a new process (#1722). Without it every
     * process reads their bytes.
     */
    identities?: PluginContentIdentities.Store;
    overlayDirs?: readonly string[];
    projectRoot?: string;
    /**
     * Digests of the source directories this load already read, by absolute path.
     * Read through, and filled with every directory this key covers.
     */
    sourceDigests?: Map<string, string>;
    ttscVersion: string;
    tsgoVersion: string;
}): string;
