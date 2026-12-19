"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GO_TOOL_SCRATCH_VARIABLES = void 0;
/**
 * The environment variables every Go tool invocation receives with ttsc's own
 * private scratch directory, whatever the caller's environment holds
 * (`spawnGoTool`). Because the caller's values never reach the tool, a recorded
 * Go reading is not keyed on them (`goToolVariables`). A host that gives each
 * compile its own temporary directory, as `@ttsc/unplugin` does, would
 * otherwise record every reading under a new name and rediscover it on every
 * generation.
 */
exports.GO_TOOL_SCRATCH_VARIABLES = Object.freeze([
    "GOTMPDIR",
    "TEMP",
    "TMP",
    "TMPDIR",
]);
//# sourceMappingURL=GO_TOOL_SCRATCH_VARIABLES.js.map