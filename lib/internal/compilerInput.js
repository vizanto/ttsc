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
 * Shared compiler input readers used by ttsx and the bundler adapters, and the
 * rules that decide which part of an input a compiler result depends on.
 */
__exportStar(require("../compiler/internal/input/compilerIncludeDirectories"), exports);
__exportStar(require("../compiler/internal/input/compilerInputTextHash"), exports);
__exportStar(require("../compiler/internal/input/listCompilerEntries"), exports);
__exportStar(require("../compiler/internal/input/nativeInputPredicateState"), exports);
__exportStar(require("../compiler/internal/input/nativeCompilerInputFilesystem"), exports);
__exportStar(require("../compiler/internal/input/packageManifestProjection"), exports);
__exportStar(require("../plugin/internal/load/DiscoveryManifestProjection"), exports);
//# sourceMappingURL=compilerInput.js.map