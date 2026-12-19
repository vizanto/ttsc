"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTsgo = exports.resolveBinary = void 0;
/**
 * Public entry of `ttsc/binary`.
 *
 * The rules that find ttsc's platform binary (an absolute `TTSC_BINARY`, the
 * per-platform package, then the repository's own dev layout) are ttsc's alone.
 * A tool host that runs one of that binary's helper commands, as
 * `@ttsc/unplugin` runs its native watch helpers, imports them from here, so
 * the helper always comes from the binary ttsc itself uses and no consumer
 * carries a copy of the rules.
 *
 * `resolveTsgo` selects the consumer's native TypeScript compiler, including
 * npm aliases targeting TypeScript used alongside legacy tooling.
 */
var resolveBinary_1 = require("../compiler/internal/resolveBinary");
Object.defineProperty(exports, "resolveBinary", { enumerable: true, get: function () { return resolveBinary_1.resolveBinary; } });
var resolveTsgo_1 = require("../compiler/internal/resolveTsgo");
Object.defineProperty(exports, "resolveTsgo", { enumerable: true, get: function () { return resolveTsgo_1.resolveTsgo; } });
//# sourceMappingURL=nativeBinary.js.map