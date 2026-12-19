import path from "node:path";

import { NativePluginArguments } from "../compiler/internal/build/NativePluginArguments";
import { resolveBinary } from "../compiler/internal/resolveBinary";
import { SidecarEnvironment } from "../compiler/internal/sharedHost/SidecarEnvironment";
import { inheritedSidecarEnv } from "../compiler/internal/sharedHost/inheritedSidecarEnv";
import { linkedTransformPlugins } from "../compiler/internal/sharedHost/linkedTransformPlugins";
import { loadProjectPlugins } from "./internal/load/loadProjectPlugins";

/**
 * Resolve a project's configured linked transform plugins and return the
 * serialized JSON manifest that ttsc's transform path passes to a native host
 * via `TTSC_LINKED_PLUGINS_JSON`.
 *
 * Returns an empty string when the project configures no linked transform
 * plugins.
 */
export function resolveLinkedTransformPlugins(
  options: {
    cacheDir?: string;
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    pluginConfigDir?: string;
    plugins?: false | readonly Record<string, unknown>[];
    projectRoot?: string;
    tsconfig?: string;
  } = {},
): string {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const loaded = loadProjectPlugins({
    binary:
      resolveBinary({
        env: SidecarEnvironment.merge(process.env, options.env),
      }) ?? "",
    cacheDir:
      options.cacheDir ??
      SidecarEnvironment.read(options.env, "TTSC_CACHE_DIR"),
    cwd,
    entries: options.plugins,
    env: inheritedSidecarEnv(options.env, undefined),
    pluginConfigDir: options.pluginConfigDir,
    projectRoot: options.projectRoot,
    tsconfig: options.tsconfig,
  });
  const linked = linkedTransformPlugins(loaded.nativePlugins);
  if (linked.length === 0) return "";
  return NativePluginArguments.serializeNativePlugins(linked);
}
