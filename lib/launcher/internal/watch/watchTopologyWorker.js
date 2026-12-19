"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Run the synchronous topology on its owned thread. Keeping native probes,
 * listings and digests together preserves transaction and baseline semantics
 * while the launcher's resident process timers remain free to run (#1758).
 */
const node_worker_threads_1 = require("node:worker_threads");
const serializeCompilerError_1 = require("../../../internal/serializeCompilerError");
const WatchTopology_1 = require("./WatchTopology");
const serveWatchTopologyWorker_1 = require("./serveWatchTopologyWorker");
const port = node_worker_threads_1.parentPort;
let membershipRevision = 0;
// When the revision last moved. A build whose report still matches the
// revision began after the launcher observed it, so after this time.
let membershipRevisionSince = Date.now();
const moveMembershipRevision = () => {
    membershipRevisionSince = Date.now();
    return ++membershipRevision;
};
const send = (reply) => port.postMessage(reply);
const topology = new WatchTopology_1.WatchTopology(node_worker_threads_1.workerData, {
    onDebug: (text) => send({ event: "debug", text }),
    onError: (location, error) => send({ event: "error", location, error: (0, serializeCompilerError_1.serializeCompilerError)(error) }),
    onInputChange: (change) => {
        if (change.invalidate === true || change.kind === "config")
            moveMembershipRevision();
        send({ event: "input", change, membershipRevision });
    },
    onProjectInputWatchRoots: (roots) => send({ event: "roots", roots }),
    onProjectInputWatchUnavailable: (roots) => send({ event: "unavailable", roots }),
    onTopologyChange: () => send({ event: "topology", membershipRevision: moveMembershipRevision() }),
});
(0, serveWatchTopologyWorker_1.serveWatchTopologyWorker)(topology, port, () => ({
    revision: membershipRevision,
    since: membershipRevisionSince,
}));
//# sourceMappingURL=watchTopologyWorker.js.map