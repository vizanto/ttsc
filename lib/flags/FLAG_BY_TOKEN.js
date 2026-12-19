"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FLAG_BY_TOKEN = void 0;
const FLAG_SCHEMA_1 = require("./FLAG_SCHEMA");
const normalizeFlagToken_1 = require("./normalizeFlagToken");
/**
 * Lookup of every declared spelling → its canonical FlagSpec, keyed by
 * {@link normalizeFlagToken}. Built once at module load so the parsing engine
 * has O(1) flag resolution. Prefer {@link resolveFlagSpec}, which applies the
 * normalization for the caller.
 */
exports.FLAG_BY_TOKEN = buildFlagIndex();
function buildFlagIndex() {
    const index = new Map();
    for (const flag of FLAG_SCHEMA_1.FLAG_SCHEMA) {
        register(index, flag.name, flag);
        for (const alias of flag.aliases ?? []) {
            register(index, alias, flag);
        }
    }
    return index;
}
function register(index, spelling, flag) {
    // Two spellings that normalize to one identity would make the schema
    // ambiguous, so the collision fails loudly at module load rather than
    // resolving to whichever row was declared last.
    const key = (0, normalizeFlagToken_1.normalizeFlagToken)(spelling);
    const existing = index.get(key);
    if (existing && existing !== flag) {
        throw new Error(`ttsc flag schema: duplicate token ${JSON.stringify(spelling)} claimed by ${existing.name} and ${flag.name}`);
    }
    index.set(key, flag);
}
//# sourceMappingURL=FLAG_BY_TOKEN.js.map