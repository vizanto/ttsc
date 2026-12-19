#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const runTtsx_1 = require("./internal/runTtsx");
void (0, runTtsx_1.runTtsx)(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
});
//# sourceMappingURL=ttsx.js.map