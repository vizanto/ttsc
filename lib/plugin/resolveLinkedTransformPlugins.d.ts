/**
 * Resolve a project's configured linked transform plugins and return the
 * serialized JSON manifest that ttsc's transform path passes to a native host
 * via `TTSC_LINKED_PLUGINS_JSON`.
 *
 * Returns an empty string when the project configures no linked transform
 * plugins.
 */
export declare function resolveLinkedTransformPlugins(options?: {
    cacheDir?: string;
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    pluginConfigDir?: string;
    plugins?: false | readonly Record<string, unknown>[];
    projectRoot?: string;
    tsconfig?: string;
}): string;
