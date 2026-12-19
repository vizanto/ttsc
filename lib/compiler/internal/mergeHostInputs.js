"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mergeHostInputs = mergeHostInputs;
const node_path_1 = __importDefault(require("node:path"));
const HostInputObservationPhase_1 = require("../../plugin/internal/load/HostInputObservationPhase");
/**
 * Join two phases' content and path witnesses by declared input. Build reports
 * keep literal keys in encounter order. Transform reports use sorted absolute
 * paths and return the second phase's declarations for reuse.
 *
 * Recheck stages that crossed a native invocation. A fresh stage already
 * carries current observations. A declaration without proof blocks reuse unless
 * discovery explicitly deferred its proof to the following stage.
 *
 * @evidence contracts/common.md#principled-implementation Each declared side needs matching evidence. A missing file has a null witness, distinct from an unavailable witness.
 * @evidence contracts/common.md#clear-and-simple-design Hashes and targets use one declaration set per stage and the same agreement rule.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Undeclared values never repair missing evidence. Only an explicitly deferred first declaration may rely on a later result.
 * @evidence contracts/common.md#meaningful-documentation The comment identifies the stage boundary and the exception for deferred plugin inputs.
 * @evidence contracts/portability.md#os-neutral-implementation Build keys are opaque. Native resolution keys transform declarations. The observation phase owns filesystem and realpath semantics.
 * @evidence contracts/performance.md#efficient-algorithms Index each input list once and visit the union once for both witnesses. Only transforms sort the union. Rechecking adds filesystem lookups and the bytes of the files hashed.
 * @evidence contracts/performance.md#reuse-equivalent-work One invocation-local phase serves both stages and both witness kinds. Each path enters the join once.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Sets and evidence maps scale with declared inputs. The phase and its filesystem observations expire on return.
 */
function mergeHostInputs(first, second, mode, deferred) {
    const paths = (inputs) => new Set(mode === "build" ? inputs : inputs?.map((input) => node_path_1.default.resolve(input)));
    const left = paths(first?.hostInputs);
    const right = paths(second.hostInputs);
    const pending = deferred?.length ? paths(deferred) : undefined;
    const hostInputs = [...left];
    for (const file of right)
        if (!left.has(file))
            hostInputs.push(file);
    if (mode !== "build")
        hostInputs.sort();
    // Literal build keys can include inherited property names.
    const witnesses = () => mode === "build" ? Object.create(null) : {};
    const hostInputHashes = witnesses();
    const hostInputRealpaths = witnesses();
    const hashes = [];
    const targets = [];
    for (const file of hostInputs) {
        const inFirst = left.has(file);
        const inSecond = right.has(file);
        const required = inFirst && !pending?.has(file);
        for (const key of ["hostInputHashes", "hostInputRealpaths"]) {
            const before = inFirst ? first?.[key] : undefined;
            const after = inSecond ? second[key] : undefined;
            const a = before && Object.hasOwn(before, file) ? before[file] : undefined;
            const b = after && Object.hasOwn(after, file) ? after[file] : undefined;
            // Deferral permits a later proof only when the first stage had none.
            // A contradiction cannot become agreement after another disk read.
            if ((required && a === undefined) ||
                (inSecond && b === undefined) ||
                (a !== undefined && b !== undefined && a !== b))
                continue;
            const value = b === undefined ? a : b;
            if (value === undefined)
                continue;
            const hash = key === "hostInputHashes";
            (hash ? hostInputHashes : hostInputRealpaths)[file] = value;
            if (mode === "both" || (mode === "first" && a !== undefined))
                (hash ? hashes : targets).push(file);
        }
    }
    if (hashes.length || targets.length) {
        const phase = HostInputObservationPhase_1.HostInputObservationPhase.create();
        HostInputObservationPhase_1.HostInputObservationPhase.hashKnownFiles(hashes, phase);
        for (const file of hashes)
            if (HostInputObservationPhase_1.HostInputObservationPhase.hash(file, phase) !== hostInputHashes[file])
                delete hostInputHashes[file];
        for (const file of targets)
            if (HostInputObservationPhase_1.HostInputObservationPhase.realpath(file, phase) !==
                hostInputRealpaths[file])
                delete hostInputRealpaths[file];
    }
    return {
        hostInputs,
        hostInputHashes,
        hostInputRealpaths,
        secondDeclared: right,
    };
}
//# sourceMappingURL=mergeHostInputs.js.map