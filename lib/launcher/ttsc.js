#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const runTtsc_1 = require("./internal/runTtsc");
const code = (0, runTtsc_1.runTtsc)(process.argv.slice(2));
if (typeof code === "number") {
    process.exitCode = code;
}
//# sourceMappingURL=ttsc.js.map