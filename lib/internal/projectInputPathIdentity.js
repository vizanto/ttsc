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
 * Public entry of `ttsc/path-identity`.
 *
 * The filesystem-identity rules that decide when two spellings name one file
 * (Windows 8.3 names, symlinks and junctions, per-directory case sensitivity,
 * extended-length prefixes) are shared by the compiler host, the watch
 * launcher, the LSP host, `@ttsc/unplugin`, and the VS Code extension. This
 * barrel is the one module path those consumers import, so the implementation
 * can keep one declaration per file below `pathIdentity/`.
 *
 * It also carries the compiler's own answer to which spelling of a selected
 * project is the one its Program and its plugins see, `resolveProjectIdentity`,
 * so an adapter that writes a config or a path for the compiler anchors it
 * exactly where the compiler would.
 */
__exportStar(require("./pathIdentity/FilesystemPathIdentity"), exports);
__exportStar(require("./pathIdentity/FilesystemPathIdentityOperations"), exports);
__exportStar(require("./pathIdentity/FilesystemPathIdentityContext"), exports);
__exportStar(require("./pathIdentity/createCaseSensitivityObservations"), exports);
__exportStar(require("./pathIdentity/createFilesystemPathIdentityContext"), exports);
__exportStar(require("./pathIdentity/isFilesystemPathIdentityWithin"), exports);
__exportStar(require("./pathIdentity/resolveFilesystemPath"), exports);
__exportStar(require("./pathIdentity/ProjectInputPathIdentity"), exports);
__exportStar(require("./pathIdentity/ProjectInputPathIdentityOperations"), exports);
__exportStar(require("./pathIdentity/ProjectInputPathIdentityContext"), exports);
__exportStar(require("./pathIdentity/createProjectInputPathIdentityContext"), exports);
__exportStar(require("./pathIdentity/isProjectInputPathIdentityWithin"), exports);
__exportStar(require("./pathIdentity/resolveProjectInputPath"), exports);
__exportStar(require("../compiler/internal/project/resolveProjectIdentity"), exports);
//# sourceMappingURL=projectInputPathIdentity.js.map