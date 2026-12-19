/**
 * Environment channel naming the file a native plugin host writes the
 * diagnostics its linked DiagnosticPlugins withdrew into. Mirrors
 * `driver.WithdrawnDiagnosticsPathEnv` on the Go side. A failed host's
 * recovery pass checks the project with no plugin and finds those diagnostics
 * again; this record is how it knows they are not errors.
 */
export declare const WITHDRAWN_DIAGNOSTICS_PATH_ENV = "TTSC_WITHDRAWN_DIAGNOSTICS_PATH";
