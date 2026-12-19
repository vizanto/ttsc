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
exports.realpathHostInput = void 0;
/**
 * Public entry of `ttsc/plugin-source`.
 *
 * A plugin's binary is keyed on its Go source and the environment it is built
 * in, and a transform envelope reports the state of every source directory its
 * binaries were built from
 * (`ITtscCompilerTransformation.ISuccess.pluginSources`). A consumer that
 * caches the output, as `@ttsc/unplugin` does, proves that state with the rule
 * the build itself applied rather than a copy of it: the state of a source
 * directory, the files and digest of its sources within that state, which of
 * its subdirectories the state passes over and which paths below it an observer
 * must hear, and the ttsc and TypeScript-Go versions every build is keyed on,
 * which name output kept beyond the process that produced it. This barrel is
 * the one module path such a consumer imports, so the implementation keeps one
 * declaration per file. Consumers also share the compiler's physical host-input
 * identity rule through this entry.
 */
var realpathHostInput_1 = require("../plugin/internal/load/realpathHostInput");
Object.defineProperty(exports, "realpathHostInput", { enumerable: true, get: function () { return realpathHostInput_1.realpathHostInput; } });
__exportStar(require("../plugin/internal/source/CompilerTarget"), exports);
__exportStar(require("../plugin/internal/source/IPluginSourceListing"), exports);
__exportStar(require("../plugin/internal/source/collectPluginSourceFiles"), exports);
__exportStar(require("../plugin/internal/source/pluginBuildVersions"), exports);
__exportStar(require("../plugin/internal/source/pluginSourceCovers"), exports);
__exportStar(require("../plugin/internal/source/pluginSourceDirectoryEvidence"), exports);
__exportStar(require("../plugin/internal/source/pluginSourceFilesSignature"), exports);
__exportStar(require("../plugin/internal/source/pluginSourceProofStorage"), exports);
__exportStar(require("../plugin/internal/source/pluginSourceDigest"), exports);
__exportStar(require("../plugin/internal/source/pluginSourceState"), exports);
__exportStar(require("../plugin/internal/source/pluginSourceStateHolds"), exports);
__exportStar(require("../plugin/internal/source/processPluginBuildEnvironment"), exports);
__exportStar(require("../plugin/internal/source/projectClockReferences"), exports);
__exportStar(require("../plugin/internal/source/provenPluginSourceDigest"), exports);
__exportStar(require("../plugin/internal/source/PluginBuildEnvironmentReadings"), exports);
__exportStar(require("../plugin/internal/source/PluginBuildEnvironmentWitness"), exports);
__exportStar(require("../plugin/internal/source/prunesPluginSourceDirectory"), exports);
//# sourceMappingURL=pluginSource.js.map