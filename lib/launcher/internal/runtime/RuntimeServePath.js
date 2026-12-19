"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RuntimeProjectOwnership = exports.RuntimeModuleFormat = exports.RuntimeManifestRegistry = exports.RuntimeEntrySources = void 0;
/**
 * Deferred barrel for the modules that serve a checked entry build's emit:
 * finding the build that owns a source, reading its output and deciding the
 * module format it loads in. A warm run serves every module of its entry
 * project through these alone, so loading them must not load the build chain of
 * `RuntimeBuildPath` (`runBuild`, the plugin loader, the compiler spawn): that
 * graph cost each warm run's process about 0.3 s before its first module ran.
 */
var RuntimeEntrySources_1 = require("./RuntimeEntrySources");
Object.defineProperty(exports, "RuntimeEntrySources", { enumerable: true, get: function () { return RuntimeEntrySources_1.RuntimeEntrySources; } });
var RuntimeManifestRegistry_1 = require("./RuntimeManifestRegistry");
Object.defineProperty(exports, "RuntimeManifestRegistry", { enumerable: true, get: function () { return RuntimeManifestRegistry_1.RuntimeManifestRegistry; } });
var RuntimeModuleFormat_1 = require("./RuntimeModuleFormat");
Object.defineProperty(exports, "RuntimeModuleFormat", { enumerable: true, get: function () { return RuntimeModuleFormat_1.RuntimeModuleFormat; } });
var RuntimeProjectOwnership_1 = require("./RuntimeProjectOwnership");
Object.defineProperty(exports, "RuntimeProjectOwnership", { enumerable: true, get: function () { return RuntimeProjectOwnership_1.RuntimeProjectOwnership; } });
//# sourceMappingURL=RuntimeServePath.js.map