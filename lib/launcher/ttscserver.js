#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const runTtscserver_1 = require("./internal/ttscserver/runTtscserver");
const code = (0, runTtscserver_1.runTtscserver)(process.argv.slice(2));
if (typeof code === "number") {
    process.exitCode = code;
}
//# sourceMappingURL=ttscserver.js.map