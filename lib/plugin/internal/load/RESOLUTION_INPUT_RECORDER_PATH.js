"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TRUSTED_PRELOAD_GRAPH_PATH = exports.PLUGIN_INPUT_OBSERVATION_PATH = exports.RESOLUTION_INPUT_RECORDER_PATH = void 0;
const node_path_1 = __importDefault(require("node:path"));
/**
 * The absolute path of the module resolution input recorder
 * (`driver/resolutioninputs/recorder.cjs`), the one file that owns which inputs
 * a resolution read.
 *
 * The recorder lives beside the Go package that embeds it, so a Go plugin's
 * config loader and ttsc's own evaluators share it rather than copy it. The
 * package ships `driver`, so the path holds wherever ttsc is installed. An
 * evaluator that runs in a clean process of its own requires it by this path.
 */
exports.RESOLUTION_INPUT_RECORDER_PATH = node_path_1.default.resolve(__dirname, "..", "..", "..", "..", "driver", "resolutioninputs", "recorder.cjs");
/** The owning runtime's observation status module, shared with isolated writers. */
exports.PLUGIN_INPUT_OBSERVATION_PATH = node_path_1.default.resolve(__dirname, "..", "..", "..", "launcher", "internal", "runtime", "PluginDescriptorInputObservation.js");
/** Compiled trusted-preload graph helper shared with the isolated CJS evaluator. */
exports.TRUSTED_PRELOAD_GRAPH_PATH = node_path_1.default.resolve(__dirname, "..", "..", "..", "..", "lib", "internal", "TrustedPreloadGraph.js");
//# sourceMappingURL=RESOLUTION_INPUT_RECORDER_PATH.js.map