"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readPluginBuildEnvironment = readPluginBuildEnvironment;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_path_1 = __importDefault(require("node:path"));
const PluginBuildEnvironmentWitness_1 = require("./PluginBuildEnvironmentWitness");
const WitnessedLoadAnswers_1 = require("./WitnessedLoadAnswers");
const goToolVariables_1 = require("./goToolVariables");
const hashPluginBuildEnvironment_1 = require("./hashPluginBuildEnvironment");
const readSourceBuildFile_1 = require("./readSourceBuildFile");
/**
 * The digest of the environment a plugin build in `directory` is keyed on
 * (`hashPluginBuildEnvironment`), taken from a record a previous process left
 * while everything the recorded reading depended on still holds.
 *
 * A reading runs `go env` and identifies GOROOT. Its record keys the caller's
 * environment through `goToolVariables`, including its optional exclusion of
 * launch state. The witness covers the Go executable, Go's environment file,
 * toolchain selection files, C toolchain executables and GOROOT. This proof is
 * shared within a process by `processPluginBuildEnvironment` and across
 * processes by `WitnessedLoadAnswers`. The caller receives the witness so it
 * can compare the same inputs after a build.
 *
 * @param goBinary The Go tool the build runs, or `undefined` for none.
 * @param directory The directory a build runs `go` in.
 * @param env The effective environment of the build.
 * @param witness Receives the paths the reading depends on.
 * @param identities Record store of the project's plugin cache; without it
 *   every call reads.
 * @param currentReadings Optional caller-owned map sharing current native
 *   witness readings across one synchronous batch of recorded-answer checks.
 * @param projectRoot The consuming project whose tree excludes temporary
 *   output.
 * @returns The environment digest.
 * @evidence contracts/common.md#principled-implementation The Go tool environment projection and the pre-read metadata witness qualify a recorded digest. A reading is recorded only after its witness held around it.
 * @evidence contracts/common.md#clear-and-simple-design One function owns the record family, so package selection, the binary key and the source state read the environment the same way.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No Go value is assumed: a missing, malformed or moved record reads Go again, and an unwitnessable reading is never recorded.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the two dependencies, the excluded variables and the admission rule.
 * @evidence contracts/portability.md#os-neutral-implementation Variables pass through the shared native-name merger. The key keeps the original cwd and a base for relative directories, and the witness keeps native path, link and stat identity.
 * @evidence contracts/performance.md#efficient-algorithms A hit hashes the variables once, parses one record and stats each witnessed path once per synchronous batch; a miss adds the reading it replaces and one witness validation.
 * @evidence contracts/performance.md#reuse-equivalent-work Equal variables, Go tool and directory share one reading across processes while its witness holds; an optional caller-owned synchronous batch map shares current witness stat observations across directories checked together and is dropped when the batch ends.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Records are single files in the plugin cache's answer directory, aged by its collector and removed by `ttsc clean`; nothing is retained in memory.
 */
function readPluginBuildEnvironment(goBinary, directory, env, witness, identities, currentReadings, projectRoot) {
    const identity = [
        // 9: pure-Go builds (CGO_ENABLED=0) omit C toolchain commands and external cgo variables.
        9,
        goBinary ?? null,
        directory,
        node_path_1.default.isAbsolute(directory) ? null : process.cwd(),
        (0, goToolVariables_1.goToolVariables)(env),
    ];
    const kept = WitnessedLoadAnswers_1.WitnessedLoadAnswers.read(identities, KIND, identity, (value) => typeof value === "string", currentReadings);
    if (kept !== undefined) {
        PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.join(witness, kept.witness);
        return kept.value;
    }
    const observed = new Map();
    const hash = node_crypto_1.default.createHash("sha256");
    (0, hashPluginBuildEnvironment_1.hashPluginBuildEnvironment)(hash, goBinary, directory, env, { readFile: readSourceBuildFile_1.readSourceBuildFile, readRawFile: readSourceBuildFile_1.readSourceBuildFile }, observed, identities, projectRoot);
    const environment = hash.digest("hex");
    PluginBuildEnvironmentWitness_1.PluginBuildEnvironmentWitness.join(witness, observed);
    WitnessedLoadAnswers_1.WitnessedLoadAnswers.write(identities, KIND, identity, environment, observed);
    return environment;
}
/** Answer family of build-environment readings (`WitnessedLoadAnswers`). */
const KIND = "plugin-build-environment";
//# sourceMappingURL=readPluginBuildEnvironment.js.map