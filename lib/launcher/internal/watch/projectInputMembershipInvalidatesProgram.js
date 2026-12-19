"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.projectInputMembershipInvalidatesProgram = projectInputMembershipInvalidatesProgram;
const node_path_1 = __importDefault(require("node:path"));
const ProjectInputWatchRules_1 = require("./ProjectInputWatchRules");
const WatchPaths_1 = require("./WatchPaths");
/**
 * Return whether a project-input population transition can reshape a Program.
 *
 * JSON is data to a ProjectRule but may simultaneously be a `resolveJsonModule`
 * source. TypeScript and JavaScript paths can likewise overlap a project-input
 * declaration. Their creation or deletion therefore requires a cold Program
 * inside the existing resident process. A filename-less event cannot identify
 * the changed member and is conservatively invalidating whenever the population
 * moved.
 *
 * @evidence contracts/common.md#principled-implementation Added or removed emittable members and package.json content changes can alter compiler resolution; unlocalized population movement conservatively invalidates the resident Program.
 * @evidence contracts/common.md#clear-and-simple-design Package selection changes, equal membership and changed compiler-capable members are separate ordered decisions.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The predicate inspects both populations instead of guessing the changed member from one named event.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain overlapping JSON/source populations and unnamed-event invalidation following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Native basename and extension APIs interpret paths; already canonical membership keys retain their producer's actual identity policy.
 * @evidence contracts/performance.md#efficient-algorithms A content-change check can inspect C supplied changed-input spellings before map equality scans up to P borrowed entries. If membership differs and the event is named, removed/added checks can visit P previous and N next entries with short-circuiting. Indexed keys, value comparison, native basename/extname and lowercasing add uncapped spelling costs; no population array is reconstructed beyond an optional one-element fallback.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work This predicate classifies supplied snapshots without coordinating compilation reuse itself.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Both populations are borrowed and no historical state or native resource is retained.
 */
function projectInputMembershipInvalidatesProgram(input) {
    if (input.contentChanged === true &&
        (input.changedInputs ??
            (input.changed === undefined ? [] : [input.changed])).some((location) => node_path_1.default.basename(location).toLowerCase() === "package.json")) {
        return true;
    }
    if (WatchPaths_1.WatchPaths.mapsEqual(input.previous, input.next))
        return false;
    if (input.changed === undefined)
        return true;
    for (const [key, location] of input.previous) {
        if (input.next.has(key) === false &&
            ProjectInputWatchRules_1.ProjectInputWatchRules.projectInputPathMayAffectProgram(location)) {
            return true;
        }
    }
    for (const [key, location] of input.next) {
        if (input.previous.has(key) === false &&
            ProjectInputWatchRules_1.ProjectInputWatchRules.projectInputPathMayAffectProgram(location)) {
            return true;
        }
    }
    return false;
}
//# sourceMappingURL=projectInputMembershipInvalidatesProgram.js.map