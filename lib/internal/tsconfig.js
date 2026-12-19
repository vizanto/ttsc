"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Public entry of `ttsc/tsconfig`.
 *
 * How a `tsconfig.json` is read is decided once, in ttsc: the JSONC grammar,
 * the resolution of an `extends` specifier by TypeScript-Go's rule, and whether
 * a plugin entry's path is relative, as ttsc's plugin loader reads it.
 * `@ttsc/unplugin` reads the same configs to build its membership policy, its
 * alias overlay, and the snapshot of the config chain, so it imports these
 * rules rather than copying them. The text rule its strict JSON reader shares
 * with every `package.json` reader, a leading byte order mark accepted as Node
 * and TypeScript accept it, is exported too (`ConfigJsonText`). This barrel is
 * the one module path such a reader imports, so the implementation keeps one
 * declaration per file.
 */
__exportStar(require("./ConfigJsonText"), exports);
__exportStar(require("../compiler/internal/project/compilerUsesCaseSensitiveFileNames"), exports);
__exportStar(require("../compiler/internal/project/parseJsonc"), exports);
__exportStar(require("../compiler/internal/project/resolveTsconfigExtends"), exports);
__exportStar(require("../compiler/internal/project/tsconfigExtendsFileCandidates"), exports);
__exportStar(require("../plugin/internal/load/isRelativePluginSpecifier"), exports);
//# sourceMappingURL=tsconfig.js.map