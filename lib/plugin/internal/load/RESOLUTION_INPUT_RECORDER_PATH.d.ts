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
export declare const RESOLUTION_INPUT_RECORDER_PATH: string;
/** The owning runtime's observation status module, shared with isolated writers. */
export declare const PLUGIN_INPUT_OBSERVATION_PATH: string;
/** Compiled trusted-preload graph helper shared with the isolated CJS evaluator. */
export declare const TRUSTED_PRELOAD_GRAPH_PATH: string;
