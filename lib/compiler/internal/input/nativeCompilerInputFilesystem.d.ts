import fs from "node:fs";
/** Native metadata, byte reads and directory entries for compiler input replay. */
export declare const nativeCompilerInputFilesystem: {
    lstat: (file: string) => fs.BigIntStats;
    stat: typeof fs.statSync;
    readFile: (file: string) => NonSharedBuffer;
    readdir: (file: string) => fs.Dirent<string>[];
    readdirRaw: typeof readRawDirectory;
    readlink: (file: string | Buffer) => NonSharedBuffer;
    realpath: typeof fs.realpathSync.native;
};
/**
 * Read POSIX names as native bytes, then classify each entry without following
 * links. Node and Bun do not share a byte-name Dirent contract. The iterator
 * keeps only the current entry's metadata alive alongside the names.
 */
declare function readRawDirectory(location: string): Iterable<fs.Dirent<Buffer>>;
export {};
