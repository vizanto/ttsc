"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseWorkspaceCheckConfigs = parseWorkspaceCheckConfigs;
const isAbsoluteLocalProjectInputPath_1 = require("./build/isAbsoluteLocalProjectInputPath");
/**
 * Decode an optional workspace owner, delegated config paths and consulted
 * ownership inputs from a check host.
 *
 * @evidence contracts/common.md#principled-implementation A missing field delegates nothing. Present lists and input keys must be absolute native paths so the receiving cwd cannot select a different project, and each input observation must use one of the host's spellings.
 * @evidence contracts/common.md#clear-and-simple-design The one-shot observation reader and the resident reply reader share this validator for the same three optional fields.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Invalid paths and observations are rejected rather than resolved against an invented origin or treated as unchanged.
 * @evidence contracts/common.md#meaningful-documentation The comment identifies the check host as the producer and every field as optional.
 * @evidence contracts/portability.md#os-neutral-implementation The shared native path classifier admits absolute filesystem paths, including Windows drive and UNC paths. No filesystem access or casing conversion occurs.
 * @evidence contracts/performance.md#efficient-algorithms Validation visits each list and input once and checks strings without copying the config list.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work No past host responses are retained or reused.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned record borrows the decoded list and owns no handle or history.
 */
function parseWorkspaceCheckConfigs(value, owner, inputs) {
    const consulted = parseWorkspaceInputs(inputs);
    if (value === undefined)
        return consulted;
    if (!Array.isArray(value) ||
        !value.every((config) => typeof config === "string" && (0, isAbsoluteLocalProjectInputPath_1.isAbsoluteLocalProjectInputPath)(config)))
        throw new Error("expected absolute workspace project config paths");
    if (owner !== undefined &&
        (typeof owner !== "string" || !(0, isAbsoluteLocalProjectInputPath_1.isAbsoluteLocalProjectInputPath)(owner)))
        throw new Error("expected an absolute workspace owner config path");
    return { ...consulted, workspaceConfigs: value, workspaceOwner: owner };
}
function parseWorkspaceInputs(value) {
    if (value === undefined)
        return {};
    if (typeof value !== "object" || value === null || Array.isArray(value))
        throw new Error("expected a workspace input observation record");
    const inputs = {};
    for (const [file, observation] of Object.entries(value)) {
        if (!(0, isAbsoluteLocalProjectInputPath_1.isAbsoluteLocalProjectInputPath)(file) ||
            typeof observation !== "string" ||
            (!WORKSPACE_INPUT_OBSERVATION.test(observation) &&
                !(observation.startsWith("realpath:") &&
                    (0, isAbsoluteLocalProjectInputPath_1.isAbsoluteLocalProjectInputPath)(observation.slice("realpath:".length)))))
            throw new Error("invalid workspace input observation");
        inputs[file] = observation;
    }
    return { workspaceInputs: inputs };
}
const WORKSPACE_INPUT_OBSERVATION = /^(?:(?:sha256|entries):[0-9a-f]{64}|file|directory|other|missing|unavailable)$/;
//# sourceMappingURL=parseWorkspaceCheckConfigs.js.map