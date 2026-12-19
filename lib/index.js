"use strict";
/**
 * Ttsc — public TypeScript entry.
 *
 * The package root intentionally exposes only the programmatic compiler class
 * and the plugin-author contracts, including passive failure descriptions and
 * invocation environment capture. CLI launcher functions, binary resolution,
 * project parsing helpers, and native build helpers stay off it so the public
 * package surface remains small and stable.
 */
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
exports.serializeCompilerError = exports.resolveCompilerEnvironment = void 0;
__exportStar(require("./plugin/ITtscCapabilityPlugin"), exports);
__exportStar(require("./plugin/CapabilityPluginResolver"), exports);
__exportStar(require("./plugin/resolveCapabilityPlugins"), exports);
__exportStar(require("./plugin/resolveLinkedTransformPlugins"), exports);
__exportStar(require("./TtscCompiler"), exports);
var resolveCompilerEnvironment_1 = require("./compiler/resolveCompilerEnvironment");
Object.defineProperty(exports, "resolveCompilerEnvironment", { enumerable: true, get: function () { return resolveCompilerEnvironment_1.resolveCompilerEnvironment; } });
__exportStar(require("./TtscServiceRequestOptions"), exports);
__exportStar(require("./TtscService"), exports);
__exportStar(require("./structures/index"), exports);
var serializeCompilerError_1 = require("./internal/serializeCompilerError");
Object.defineProperty(exports, "serializeCompilerError", { enumerable: true, get: function () { return serializeCompilerError_1.serializeCompilerError; } });
//# sourceMappingURL=index.js.map