"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BATCH_ENV = void 0;
/**
 * Environment marker set to `"1"` on native plugin and compiler host spawns
 * that run one batch command and exit, and cleared on every resident spawn.
 * Mirrors `driver.BatchEnv` on the Go side.
 */
exports.BATCH_ENV = "TTSC_BATCH";
//# sourceMappingURL=BATCH_ENV.js.map