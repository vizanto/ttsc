import type { FlagSpec } from "./FlagSpec";
/**
 * Lookup of every declared spelling → its canonical FlagSpec, keyed by
 * {@link normalizeFlagToken}. Built once at module load so the parsing engine
 * has O(1) flag resolution. Prefer {@link resolveFlagSpec}, which applies the
 * normalization for the caller.
 */
export declare const FLAG_BY_TOKEN: ReadonlyMap<string, FlagSpec>;
