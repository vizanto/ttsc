"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.nativeCompilerInputFilesystem = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
/** Native metadata, byte reads and directory entries for compiler input replay. */
exports.nativeCompilerInputFilesystem = {
    lstat: (file) => node_fs_1.default.lstatSync(file, { bigint: true }),
    stat: node_fs_1.default.statSync,
    readFile: (file) => node_fs_1.default.readFileSync(file),
    readdir: (file) => node_fs_1.default.readdirSync(file, { withFileTypes: true }),
    readdirRaw: readRawDirectory,
    readlink: (file) => node_fs_1.default.readlinkSync(file, { encoding: "buffer" }),
    realpath: node_fs_1.default.realpathSync.native,
};
/**
 * Read POSIX names as native bytes, then classify each entry without following
 * links. Node and Bun do not share a byte-name Dirent contract. The iterator
 * keeps only the current entry's metadata alive alongside the names.
 */
function* readRawDirectory(location) {
    const directory = node_path_1.default.resolve(location);
    const prefix = Buffer.from(directory.endsWith(node_path_1.default.sep) ? directory : directory + node_path_1.default.sep);
    for (const name of node_fs_1.default.readdirSync(location, { encoding: "buffer" })) {
        const stats = node_fs_1.default.lstatSync(Buffer.concat([prefix, name]));
        yield Object.assign(stats, {
            name,
            parentPath: location,
            path: location,
        });
    }
}
//# sourceMappingURL=nativeCompilerInputFilesystem.js.map