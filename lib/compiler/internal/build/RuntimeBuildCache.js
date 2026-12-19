"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RuntimeBuildCache = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const RuntimeTrash_1 = require("../../../internal/RuntimeTrash");
const systemTempOutsideProject_1 = require("../../../internal/systemTempOutsideProject");
const RuntimeProjectMarker_1 = require("../../../launcher/internal/runtime/RuntimeProjectMarker");
const readDependencyCache_1 = require("../../../launcher/internal/runtime/readDependencyCache");
const readPosixDirectoryEntries_1 = require("../../../plugin/internal/source/readPosixDirectoryEntries");
const recordCacheFileUse_1 = require("../../../plugin/internal/source/recordCacheFileUse");
const RuntimeBuildAdmission_1 = require("./RuntimeBuildAdmission");
const RuntimeBuildExplanation_1 = require("./RuntimeBuildExplanation");
const RuntimeEmitBundle_1 = require("./RuntimeEmitBundle");
/**
 * Persist completed private runtime emits as checksummed, atomically published
 * documents: a JSON record and, beside it, a raw bundle of the output bytes.
 * Readers copy admitted bytes into their own run directory as files or one lazy
 * runtime bundle, so collection cannot remove an executing emit. Input
 * discovery and producer-proof admission belong to the supplied owners.
 *
 * A stored result is proven in one of two ways. A producer that reports every
 * input observation it made lets the request name its document by everything
 * except the filesystem's state and prove it by replaying those observations,
 * so a hit observes no input to find it and keeps one document per build
 * configuration. Either name is further split by the environment variables the
 * build's plugins recorded reading: a build is stored and parked under the
 * values of exactly the variables it read, and the variable sets builds of a
 * name read are registered beside its documents, so every value keeps its own
 * build. Any other producer is named by a complete input snapshot, which is
 * then the proof.
 *
 * Storing a fresh build reads every output back and replays its proof, which
 * cost more than the build when it ran before the program started
 * (samchon/ttsc#1859). A caller that runs a program therefore takes the
 * publication and advances it while the program runs. When the program ends
 * first, the build is parked: its output directory moves into the store by one
 * rename, beside a job holding the result and what proving it needs. The next
 * request of the same build proves the parked build and, if it holds, moves its
 * outputs into its own run by another rename, without compiling or reading
 * them; a caller that cannot run a program publishes it in place instead. A
 * parked build is always newer than the stored record of the same request, so
 * it is tried first.
 *
 * @evidence contracts/common.md#principled-implementation Content-addressed snapshots select a checksummed JSON record of the proof and result, with its outputs beside it in the run bundle's own raw layout (RuntimeEmitBundle.archive) and bound to the record by its checksum. A parked build is the same result and outputs, moved whole, with the job the proof needs; adopting one proves it as a record is proven. SHA-256 consumes exact UTF-8 text and exact output bytes; native normalization rejects absolute, dot, parent and Windows drive-relative output coordinates. Relocation changes producer output coordinates and private-root stream text while retaining source paths.
 * @evidence contracts/common.md#clear-and-simple-design One operation coordinates lookup, proof, restore, adoption and publication, and one Publication hands the deferred part to its caller; RuntimeEmitBundle owns lazy byte representation, while input capture and producer validation remain separate callbacks.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Misses execute the original build exactly once; failed or absent proofs never manufacture successful output. Every transported output must be a normalized private descendant, without filename or consumer-name exceptions.
 * @evidence contracts/common.md#meaningful-documentation Native prose distinguishes persistent storage, run-owned copies and proof ownership; run states callback stability and failure behavior, and private helper comments identify byte, path and relocation domains.
 * @evidence contracts/portability.md#os-neutral-implementation Native paths, lstat, relative/join and rename own storage and containment, including Windows drive-relative rejection. Source coordinates remain unchanged; transported symlinks are refused rather than followed.
 * @evidence contracts/performance.md#efficient-algorithms Lookup hashes snapshot text, lists the identity's registered variable sets and probes one document per set, parses the found record and reads only the bundle's index. Runtime restoration copies the bundle as the run's own, verifies its bodies once and reserves each distinct output directory; ordinary SDK restoration writes each verified output. Parking and adoption are renames independent of output count. Publication scales with output bytes and entries, read eight at a time on the thread pool when deferred; relocation scans producer paths and streams.
 * @evidence contracts/performance.md#reuse-equivalent-work Equal snapshots reuse completed emits only after independent producer admission; a hit proves its inputs once, a publication brackets its build with a second proof, and an adopted parked build, proven by its adoption, is stored without a third. A restored run owns its copied bytes and rebased output ledger; an adopting run owns the moved outputs; one run at a time produces a request (RuntimeBuildAdmission) and the others wait once for its build to be stored or parked and reuse it, or build at once when it was not, publishers cannot expose partial documents, and only one adopter can take a parked build.
 * @evidence contracts/performance.md#bound-retention-and-release-resources A record and its bundle are each capped at 128 MiB, and both join the existing collected single-file cache population; a collected half makes the pair a miss. Each variable set an identity registered is one immutable file of variable names in the same population, touched by every hit it selects; collecting a set leaves its builds unreachable until a build of those values registers it again. Parked builds are discarded by the next request that cannot adopt them and otherwise age out with the collection policy. Snapshots and output buffers are invocation-owned; staging removal is attempted in finally and run owners release output. Cleanup or collector failures can retain files; helpers retain no handles or history.
 */
var RuntimeBuildCache;
(function (RuntimeBuildCache) {
    const FORMAT = "ttsx-runtime-build-v3";
    const MAX_BYTES = 128 * 1024 * 1024;
    /**
     * Reuse a proven private emit, or invoke the original producer once. Capture
     * returns a deterministic complete input snapshot, or undefined to decline
     * caching. With an identity and a replay, the snapshot is not captured: the
     * identity names the request and the replay proves the stored result, and
     * only a result carrying replayable observations is published under it.
     * Either name holds one document per value of the environment variables a
     * build recorded reading, read through `environmentValue`. Admission must
     * validate the producer's extra input observations; the second argument is
     * the output root that producer actually used. Cache IO or cache-admission
     * failure costs reuse only. Errors thrown by the original build retain their
     * normal failure policy. With `defer`, a fresh or adopted build returns
     * before it is stored and the caller owns its publication. With `parkIn`, the
     * run owner receives the park request through the private run directory,
     * before any adoption takes a build from the store.
     *
     * A miss is produced by one run at a time. The producer holds the request's
     * admission from the miss until its build is stored or parked: inline, when
     * its publication settles, or when it parks. A run that misses meanwhile
     * waits and looks again, once: when it misses again, because the build failed
     * or was not stored, it builds at once without waiting for another producer.
     * A `parkIn` build, whose launcher parks it only when the program ends,
     * publishes at once when a run is waiting for it. A run that adopts a parked
     * build holds the admission, when free, until it is stored or parked again.
     *
     * @evidence contracts/common.md#principled-implementation Lookup proves the stored result once, by an equal input snapshot or by replaying the observations it carries, and publication brackets its build with a second proof, preserving the actual producer result and require explicit extra-input admission; files or a run-owned checksummed bundle are established before the result is rebased.
     * @evidence contracts/common.md#clear-and-simple-design Snapshot, proof and build callbacks expose their independent responsibilities while the operation alone owns storage and restore cleanup.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Only successful complete emits are published; malformed, oversized, damaged or unproved documents fall through to the caller's real producer without changing compiler selection.
     * @evidence contracts/common.md#meaningful-documentation Native prose states complete-snapshot meaning, producer-root coordinates, callback error policy and recoverable cache IO.
     * @evidence contracts/portability.md#os-neutral-implementation Native lstat refuses aliases, path.relative checks containment and native mkdir/write/rename preserve byte payloads and host path semantics.
     * @evidence contracts/performance.md#efficient-algorithms Snapshot owners govern input work; a hit parses the record and the bundle's index, copies the bundle once and hashes its bodies once, with no text encoding of output bytes. Runtime hits place one bundle plus distinct directories instead of all output files; publication walks private fresh output and writes it once.
     * @evidence contracts/performance.md#reuse-equivalent-work A format-and-snapshot digest, or a format-and-identity digest for a replayed proof, names the request, and each variable set its builds registered, with the current values, names one candidate document; checksum, output grammar, producer admission and, where used, the replay of the result's own observations are independent reuse gates, and a restore reads no input that a second capture could protect. A miss calls build once; a run that missed while another produced the request waits for that build and looks again instead, and builds only when it still misses, then without waiting a second time.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Call-local output buffers and the written document are bounded by the 128 MiB admission ceiling; partial restores are unlinked and staging removal is attempted in finally. Collector failures can retain files under the existing cache policy.
     */
    function run(props) {
        return serve(props, false);
    }
    RuntimeBuildCache.run = run;
    /** {@link run}, for a run that already waited for another producer. */
    function serve(props, waited) {
        const report = (outcome, reason, key, outputs, materialized, detail) => RuntimeBuildExplanation_1.RuntimeBuildExplanation.report({
            outcome,
            reason,
            key,
            project: props.project,
            outputs,
            materialized,
            detail,
        });
        if (props.directory === undefined) {
            report("bypassed", "persistence-disabled");
            return props.build();
        }
        // A replayed proof needs no input observation to find its document; a
        // snapshot proof is the document's name. Either states what the stored
        // entry must say, how it is proven, and how a fresh build is bracketed.
        let proof;
        // Inputs that moved in earlier proofs of this request, asked first by the
        // next replay; the record that keeps them is named once the key is known.
        let moved = [];
        let movedFile;
        const noteMoved = (file) => {
            moved = [file, ...moved.filter((entry) => entry !== file)].slice(0, 16);
            if (movedFile !== undefined)
                try {
                    if (props.canChange === undefined)
                        node_fs_1.default.writeFileSync(movedFile, JSON.stringify(moved));
                    else if (props.canChange(node_path_1.default.dirname(movedFile)) &&
                        node_fs_1.default
                            .lstatSync(movedFile, { throwIfNoEntry: false })
                            ?.isSymbolicLink() !== true) {
                        const temporary = movedFile + "." + node_crypto_1.default.randomUUID() + ".tmp";
                        try {
                            node_fs_1.default.writeFileSync(temporary, JSON.stringify(moved), {
                                flag: "wx",
                            });
                            node_fs_1.default.renameSync(temporary, movedFile);
                        }
                        finally {
                            if (props.canChange(node_path_1.default.dirname(temporary)))
                                node_fs_1.default.rmSync(temporary, { force: true });
                        }
                    }
                }
                catch {
                    /* Only the order of a later replay depends on it. */
                }
        };
        try {
            const identity = props.replay === undefined ? undefined : props.identity?.();
            if (identity !== undefined) {
                const replay = props.replay;
                proof = {
                    text: "replay\0" + identity,
                    field: "identity",
                    value: identity,
                    restores: (result, emitDir) => {
                        if (!props.admit(result, emitDir))
                            return "unproved runtime cache document";
                        const changed = replay(result, emitDir, moved);
                        if (changed)
                            noteMoved(changed);
                        return changed === undefined
                            ? undefined
                            : "runtime input moved: " + changed;
                    },
                    publishes: function* (result, emitDir) {
                        if (result.compilerObservations === undefined)
                            return ["compiler-observations-unavailable"];
                        if (props.identity() !== identity)
                            return ["inputs-changed", "build identity changed"];
                        if (!props.admit(result, emitDir))
                            return ["producer-proof-refused"];
                        // Nothing moved since the compiler read it, so the observations
                        // describe the disk the next lookup will be compared with.
                        yield;
                        const changed = props.replaySteps === undefined
                            ? replay(result, emitDir, moved)
                            : yield* props.replaySteps(result, emitDir, moved);
                        if (changed)
                            noteMoved(changed);
                        return changed === undefined
                            ? undefined
                            : ["inputs-changed", "runtime input moved: " + changed];
                    },
                };
            }
            else {
                const snapshot = props.capture();
                if (snapshot !== undefined)
                    proof = {
                        text: snapshot,
                        field: "snapshot",
                        value: snapshot,
                        restores: (result, emitDir) => props.admit(result, emitDir)
                            ? undefined
                            : "unproved runtime cache document",
                        publishes: (result, emitDir) => lift(props.capture() !== snapshot
                            ? ["inputs-changed", "input snapshot changed"]
                            : props.admit(result, emitDir)
                                ? undefined
                                : ["producer-proof-refused"]),
                    };
            }
        }
        catch {
            /* An unavailable proof is a miss. */
        }
        if (proof === undefined) {
            report("ineligible", "input-snapshot-unavailable");
            return props.build();
        }
        const directory = props.directory;
        if (props.canChange?.(directory) === false)
            return props.build();
        const launcherAdopts = props.canChange !== undefined &&
            props.parkIn === undefined &&
            props.defer !== undefined;
        const parkReceiptRun = launcherAdopts ? props.runDir : props.parkIn;
        const requiresParkReceipt = props.canChange !== undefined && parkReceiptRun !== undefined;
        if ((launcherAdopts && parkReceiptRun === undefined) ||
            (parkReceiptRun !== undefined &&
                props.canChange?.(node_path_1.default.join(parkReceiptRun, PARKS_DIRNAME)) === false))
            return props.build();
        // A plugin's environment reads are reported by its build, after the
        // request is named, so they cannot name the request's document. Each build
        // is stored and parked under the identity and the values of exactly the
        // variables it read, and every variable set a build of this identity read
        // is registered beside its documents, one immutable file per set. A request
        // tries each registered set with its current values, so every value of a
        // read variable keeps its own build, a newly read variable leaves the
        // builds of other sets reachable, and concurrent runs cannot unregister one
        // another's sets (samchon/ttsc#1870). A build that read no declared
        // variable is stored under the identity itself.
        const identity = digest(FORMAT + "\0" + proof.text);
        const lockDir = node_path_1.default.join(directory, identity + ".lock");
        const sets = node_path_1.default.join(directory, identity + ".environment");
        const keyOf = (names) => environmentKey(identity, names.map((name) => [name, props.environmentValue?.(name) ?? null]));
        /** The variables `result`'s plugins recorded reading, name-ordered. */
        const readNames = (result) => Object.keys(result.environmentInputs ?? {}).sort();
        /** Register `names` as a variable set some build of this identity read. */
        const register = (names) => {
            if (names.length === 0 || props.canChange?.(sets) === false)
                return;
            const file = node_path_1.default.join(sets, digest(JSON.stringify(names)) + ".json");
            // One set is always the same bytes, so an existing file is final.
            if (node_fs_1.default.existsSync(file))
                return;
            // Collection removes an emptied set directory, so a write that lost it
            // between creating it and renaming into it tries once more.
            for (let attempt = 0; attempt < 2; ++attempt) {
                const temporary = node_path_1.default.join(sets, `${node_crypto_1.default.randomUUID()}.tmp`);
                try {
                    node_fs_1.default.mkdirSync(sets, { recursive: true });
                    node_fs_1.default.writeFileSync(temporary, JSON.stringify(names), { flag: "wx" });
                    node_fs_1.default.renameSync(temporary, file);
                    return;
                }
                catch {
                    try {
                        node_fs_1.default.unlinkSync(temporary);
                    }
                    catch {
                        /* Never written, or collection owns it. */
                    }
                }
            }
        };
        // The keys this request can be stored under: each registered set with its
        // current values, most recently used first, then the identity itself.
        const candidates = [];
        try {
            const registered = [];
            for (const name of props.canChange?.(sets) === false
                ? []
                : node_fs_1.default.readdirSync(sets)) {
                if (!name.endsWith(".json"))
                    continue;
                const set = node_path_1.default.join(sets, name);
                try {
                    if (props.canChange !== undefined && !node_fs_1.default.lstatSync(set).isFile())
                        continue;
                    const names = JSON.parse(node_fs_1.default.readFileSync(set, "utf8"));
                    if (Array.isArray(names) &&
                        names.length !== 0 &&
                        names.every((entry) => typeof entry === "string"))
                        registered.push({
                            names: [...new Set(names)].sort(),
                            set,
                            used: node_fs_1.default.statSync(set).mtimeMs,
                        });
                }
                catch {
                    /* Collected or torn: its builds are tried under another set or not. */
                }
            }
            for (const entry of registered.sort((a, b) => b.used - a.used))
                candidates.push({ key: keyOf(entry.names), set: entry.set });
        }
        catch {
            /* No build of this identity has registered a variable set yet. */
        }
        candidates.push({ key: identity });
        const key = candidates[0].key;
        // A stored build is two files. The record is checksummed JSON carrying the
        // proof and the producer's result, as it always was, so it stays readable
        // to whoever inspects the directory. The output bytes live beside it in
        // the run bundle's own raw layout, bound to the record by its checksum, so
        // restoring them is one file copy instead of decoding text. Builds whose
        // publication their run did not finish are parked beside them, each with
        // its outputs and what publishing them still needs (`park`).
        const documentOf = (key) => ({
            file: node_path_1.default.join(directory, key + ".json"),
            bodies: node_path_1.default.join(directory, key + ".bundle"),
            parked: node_path_1.default.join(directory, key + ".pending"),
        });
        const parkDestination = (key) => node_path_1.default.join(documentOf(key).parked, `${Date.now()}-${process.pid}-${node_crypto_1.default.randomUUID()}`);
        movedFile = node_path_1.default.join(directory, identity + ".moved.json");
        try {
            const recorded = props.canChange !== undefined && !node_fs_1.default.lstatSync(movedFile).isFile()
                ? undefined
                : JSON.parse(node_fs_1.default.readFileSync(movedFile, "utf8"));
            if (Array.isArray(recorded) &&
                recorded.every((entry) => typeof entry === "string"))
                moved = recorded;
        }
        catch {
            /* No input of this request has moved yet. */
        }
        /**
         * Restore the stored build of `candidate`, or report why it cannot serve. A
         * candidate with no document answers `"missing"` without a report, so a
         * request reports one miss for all of its candidates.
         */
        const lookup = (candidate) => {
            const { key } = candidate;
            const { file, bodies } = documentOf(key);
            const restored = [];
            let operation = "lookup";
            try {
                if (props.canChange?.(directory) === false)
                    return "missing";
                const stat = node_fs_1.default.lstatSync(file);
                operation = "document-validation";
                if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_BYTES)
                    throw new Error("unusable runtime cache document");
                const text = node_fs_1.default.readFileSync(file, "utf8");
                const headerEnd = text.indexOf("\n");
                if (headerEnd === -1)
                    throw new Error("invalid runtime cache checksum");
                const record = JSON.parse(text.slice(0, headerEnd));
                const payload = text.slice(headerEnd + 1);
                if (record?.format !== FORMAT || record.hash !== digest(payload))
                    throw new Error("invalid runtime cache checksum");
                const entry = JSON.parse(payload);
                if (props.canChange !== undefined && !node_fs_1.default.lstatSync(bodies).isFile())
                    throw new Error("aliased runtime cache outputs");
                const document = RuntimeEmitBundle_1.RuntimeEmitBundle.inspect(bodies);
                // A bundle published for another record, or left by an interrupted
                // publication, never supplies this record's outputs.
                if (document.annex !== record.hash)
                    throw new Error("runtime cache outputs belong to another record");
                if (entry[proof.field] !== proof.value ||
                    typeof entry.emitDir !== "string" ||
                    !node_path_1.default.isAbsolute(entry.emitDir) ||
                    entry.result?.status !== 0)
                    throw new Error("unproved runtime cache document");
                operation = "input-proof";
                const refused = proof.restores(entry.result, entry.emitDir);
                if (refused !== undefined)
                    throw new Error(refused);
                operation = "document-validation";
                const names = new Set(document.names);
                if (names.size === 0)
                    throw new Error("empty runtime cache document");
                for (const output of Object.keys(entry.result.emittedSources ?? {}))
                    if (!names.has(node_path_1.default.relative(entry.emitDir, output)))
                        throw new Error("missing runtime cache provenance output");
                operation = "output-restoration";
                if (props.canChange !== undefined &&
                    !canMoveTree(props.emitDir, props.canChange))
                    throw new Error("unsafe runtime restore destination");
                // Stamped before restoring: a restored bundle can be a link to the
                // same file, whose stamps then stay as its validation saw them.
                (0, recordCacheFileUse_1.recordCacheFileUse)(file);
                (0, recordCacheFileUse_1.recordCacheFileUse)(bodies);
                if (candidate.set !== undefined)
                    (0, recordCacheFileUse_1.recordCacheFileUse)(candidate.set);
                const bundleFile = node_path_1.default.join(props.emitDir, RuntimeEmitBundle_1.RuntimeEmitBundle.filename);
                const bundled = props.bundle === true &&
                    document.bundleable &&
                    RuntimeEmitBundle_1.RuntimeEmitBundle.restore(bodies, props.emitDir, document.names);
                if (bundled) {
                    // The run owns one complete file, so collection of the persistent
                    // document cannot remove an active child's bytes. Opening it
                    // verifies every copied body against the index, so a damaged
                    // document is a miss here rather than an error in whoever reads the
                    // artifact next.
                    restored.push(bundleFile);
                    if (RuntimeEmitBundle_1.RuntimeEmitBundle.shared(props.emitDir) === undefined)
                        throw new Error("restored runtime bundle is missing");
                }
                else
                    RuntimeEmitBundle_1.RuntimeEmitBundle.extract(bodies, props.emitDir, restored);
                // The document's bytes are immutable and checksummed, and the proof
                // above held at one instant. Restoring reads no input, so a second
                // proof could only move that instant: the run would be as old as its
                // sources either way, at twice the proof's cost (samchon/ttsc#1852).
                // Publication still brackets the build.
                report("reused", undefined, key, document.names.length, bundled ? 1 : document.names.length);
                return {
                    ...relocate(entry.result, entry.emitDir, props.emitDir),
                    ...(bundled ? { bundledOutputs: true } : {}),
                };
            }
            catch (error) {
                const code = error.code;
                for (const output of restored)
                    try {
                        node_fs_1.default.unlinkSync(output);
                    }
                    catch {
                        /* Rejected cache output cannot prevent the ordinary producer. */
                    }
                if (operation === "lookup" && code === "ENOENT")
                    return "missing";
                report("miss", operation + "-failed", key, undefined, undefined, error instanceof Error ? error.message : String(error));
                return undefined;
            }
        };
        /**
         * Publish `result`, built with its outputs under `emitDir` and now found
         * under `outputs`, one bounded step per iteration. The generator returns
         * whether a record was written; every refusal is reported where it occurs.
         */
        function* publication(fresh, emitDir, outputs, record, options = {}) {
            const result = yield* record(fresh);
            options.onRecorded?.(result);
            // The document is named by the values of exactly the variables this
            // build read, which a request with those values computes from its set.
            const reads = readNames(result);
            const key = keyOf(reads);
            const { file: targetFile, bodies: targetBodies } = documentOf(key);
            yield;
            const unpublishable = options.proven === true
                ? undefined
                : yield* proof.publishes(result, emitDir);
            if (unpublishable !== undefined) {
                report("not-recorded", unpublishable[0], key, undefined, undefined, unpublishable[1]);
                return false;
            }
            yield;
            const names = [];
            const pending = [outputs];
            while (pending.length !== 0) {
                const current = pending.pop();
                if (props.canChange?.(current) === false &&
                    (options.markerProofs === undefined ||
                        !readDependencyCache_1.readDependencyCache.canUseEmit(emitDir, current, result.emittedSources ?? {}, props.canChange, options.markerProofs)))
                    throw new Error("unsafe runtime publication outputs");
                for (const child of node_fs_1.default.readdirSync(current, { withFileTypes: true })) {
                    const target = node_path_1.default.join(current, child.name);
                    if (child.isSymbolicLink())
                        throw new Error("aliased runtime output");
                    if (child.isDirectory())
                        pending.push(target);
                    else if (child.isFile())
                        names.push(target);
                    else
                        throw new Error("nonordinary runtime output");
                }
            }
            // Reading thousands of outputs is the longest part of a publication.
            // A run that publishes while its program executes reads them eight at a
            // time on the thread pool, a third of the time one by one took on
            // Windows, where each open pays the filesystem filter stack; an inline
            // publication reads them in batches it can stop between.
            const files = new Array(names.length);
            if (options.parallel === true)
                for (let start = 0; start < names.length; start += 512) {
                    const end = Math.min(names.length, start + 512);
                    let next = start;
                    let failure;
                    yield Promise.all(Array.from({ length: Math.min(8, end - start) }, async () => {
                        while (next < end && failure === undefined) {
                            const index = next++;
                            try {
                                files[index] = [
                                    node_path_1.default.relative(outputs, names[index]),
                                    await node_fs_1.default.promises.readFile(names[index]),
                                ];
                            }
                            catch (error) {
                                failure ??= error;
                            }
                        }
                    }));
                    if (failure !== undefined)
                        throw failure;
                }
            else
                for (let index = 0; index < names.length; ++index) {
                    files[index] = [
                        node_path_1.default.relative(outputs, names[index]),
                        node_fs_1.default.readFileSync(names[index]),
                    ];
                    if ((index + 1) % 256 === 0)
                        yield;
                }
            const outputBytes = files.reduce((sum, [, bytes]) => sum + bytes.length, 0);
            if (outputBytes > MAX_BYTES) {
                report("not-recorded", "output-byte-limit", key);
                return false;
            }
            if (files.length === 0) {
                report("not-recorded", "no-emitted-outputs", key);
                return false;
            }
            // The compiler's emitted-file listing repeats outputs the provenance and
            // the bundle already name, and nothing that restores a build reads it,
            // so the record does not carry every output path a second time.
            const { emittedFiles: _listed, ...recorded } = result;
            const payload = JSON.stringify({
                [proof.field]: proof.value,
                emitDir,
                result: recorded,
            });
            const hash = digest(payload);
            // The header line carries the format and the payload's hash, so a lookup
            // hashes the payload's exact text and parses it once, rather than
            // parsing it as an escaped string first.
            const text = `${JSON.stringify({ format: FORMAT, hash })}\n${payload}`;
            // The index adds a path and a hash per output to the bodies.
            if (Buffer.byteLength(text) > MAX_BYTES ||
                outputBytes +
                    files.reduce((sum, [name]) => sum + Buffer.byteLength(name) + 128, 0) >
                    MAX_BYTES) {
                report("not-recorded", "document-byte-limit", key);
                return false;
            }
            yield;
            if (props.canChange !== undefined)
                for (const [name, bytes] of files) {
                    if (!systemTempOutsideProject_1.systemTempOutsideProject.isProjectMarker(node_path_1.default.basename(name)))
                        continue;
                    const output = node_path_1.default.join(outputs, name);
                    const marker = options.markerProofs?.[output];
                    if (marker === undefined ||
                        digest(bytes) !== marker.output ||
                        !RuntimeProjectMarker_1.RuntimeProjectMarker.matches(output, result.emittedSources?.[output], marker))
                        throw new Error("unproved runtime project marker");
                }
            const prepared = prepareDirectory(directory, props.canChange);
            if (prepared === "refused")
                return false;
            if (prepared === "aliased") {
                report("not-recorded", "aliased-cache-directory", key);
                return false;
            }
            // The set is registered first and the record last, so a request that
            // finds the set finds the record once it exists. The outputs precede the
            // record, so a record is never visible before the bundle it names; a
            // reader that meets a newer bundle under an older record sees the
            // checksum differ and builds.
            register(reads);
            const staging = node_crypto_1.default.randomUUID();
            let temporary = node_path_1.default.join(directory, `${key}.${staging}.bundle.tmp`);
            try {
                RuntimeEmitBundle_1.RuntimeEmitBundle.archive(temporary, files, hash);
                node_fs_1.default.renameSync(temporary, targetBodies);
                temporary = node_path_1.default.join(directory, `${key}.${staging}.tmp`);
                node_fs_1.default.writeFileSync(temporary, text, { flag: "wx" });
                node_fs_1.default.renameSync(temporary, targetFile);
                temporary = undefined;
            }
            finally {
                if (temporary !== undefined)
                    try {
                        node_fs_1.default.unlinkSync(temporary);
                    }
                    catch {
                        /* Rename or later collection owns it. */
                    }
            }
            report("recorded", undefined, key, files.length, 0);
            return true;
        }
        /**
         * Drive the publication of `result` to its end, reporting an IO failure as
         * refusal under the key it would be stored under.
         */
        const finish = (result, steps) => {
            try {
                for (;;) {
                    const next = steps.next();
                    if (next.done === true)
                        return next.value;
                }
            }
            catch {
                report("not-recorded", "cache-publication-io-or-output-failure", keyOf(readNames(result)));
                return false;
            }
        };
        /**
         * Hand `result`, whose outputs are under `props.emitDir`, to the caller
         * that runs the program first: it is stored while the program executes, and
         * parked when the program ends first. `state` is what completing it in
         * another process needs; a recorded result carries its observations already
         * and needs none.
         */
        const defer = (result, record, state, recorded, carried, prior, markerProofs, admission) => {
            // A record step that finished before the program ended is kept: the
            // parked build then carries its observations, and the request that
            // adopts it replays them instead of hashing its inputs again.
            const steps = publication(result, props.emitDir, props.emitDir, record, {
                onRecorded: (completed) => {
                    result = completed;
                    recorded = true;
                    state = undefined;
                },
                // An adopted build was proven by the lookup that adopted it.
                proven: carried !== undefined,
                parallel: markerProofs === undefined,
                markerProofs,
            });
            let settled = false;
            // A publishing park-in process leaves the build to its run owner until
            // it is stored, and then takes that back (`withdraw`).
            const publishing = props.parkIn !== undefined && props.defer !== undefined;
            let withdraw;
            const pending = {
                step: () => {
                    if (settled)
                        return true;
                    try {
                        const next = steps.next();
                        if (next.done === true) {
                            if (next.value === true)
                                withdraw?.();
                            if (next.value === true &&
                                carried?.launcherAdoption !== undefined) {
                                try {
                                    if (props.canChange?.(carried.directory) === true &&
                                        parkedIdentity(carried.directory) ===
                                            carried.launcherAdoption.carriedIdentity)
                                        node_fs_1.default.writeFileSync(node_path_1.default.join(carried.directory, PUBLISHED_FALLBACK), "", { flag: "wx" });
                                }
                                catch {
                                    /* The receipt still preserves the build if marking fails. */
                                }
                            }
                            admission?.release();
                            return (settled = true);
                        }
                        return next.value instanceof Promise
                            ? next.value.then(() => undefined, () => undefined)
                            : false;
                    }
                    catch {
                        report("not-recorded", "cache-publication-io-or-output-failure", keyOf(readNames(result)));
                        admission?.release();
                        return (settled = true);
                    }
                },
                request: () => {
                    if (settled)
                        return undefined;
                    settled = true;
                    if (markerProofs !== undefined) {
                        // Complete the archive while the emit is still available. Raw
                        // parking and cleanup keep their ordinary-directory guards.
                        finish(result, steps);
                        return undefined;
                    }
                    return plan(true);
                },
                park() {
                    if (publishing) {
                        // The saved request already leaves the build to the run owner.
                        settled = true;
                        admission?.release();
                        return;
                    }
                    try {
                        const request = this.request();
                        if (request !== undefined &&
                            !park(request, props.runDir, directory, props.canChange))
                            report("not-recorded", "cache-publication-io-or-output-failure", keyOf(readNames(result)));
                    }
                    finally {
                        // Parked, the build is findable by the runs that waited for it.
                        admission?.release();
                    }
                },
            };
            /** What parking this build moves, as it stands now. */
            function plan(parking) {
                // Parked under the values of the variables it read and registered
                // now, so a request with other values neither finds nor discards it.
                const reads = readNames(result);
                const key = keyOf(reads);
                register(reads);
                if (parking)
                    report("parked", undefined, key);
                const parked = parkDestination(key);
                const sameVariant = prior?.filter((candidate) => node_path_1.default.dirname(candidate.directory) === node_path_1.default.dirname(parked));
                const outputIdentity = sameVariant === undefined ? undefined : parkedIdentity(props.emitDir);
                return carried !== undefined
                    ? {
                        outputs: props.emitDir,
                        parked,
                        carried: carried.directory,
                        job: carried.job,
                    }
                    : {
                        outputs: props.emitDir,
                        parked,
                        replacement: outputIdentity === undefined || sameVariant === undefined
                            ? undefined
                            : { outputIdentity, prior: sameVariant },
                        job: {
                            format: PARKED_FORMAT,
                            [proof.field]: proof.value,
                            emitDir: props.emitDir,
                            result,
                            recorded,
                            state,
                        },
                    };
            }
            if (props.parkIn === undefined) {
                props.defer(pending);
                return true;
            }
            if (publishing && markerProofs === undefined) {
                // A prebuild worker stores its builds after building them. Until a
                // build is stored, the request saved for it, or the receipt its
                // adoption saved, leaves it to the run owner, so a worker stopped
                // first loses nothing. A stored build takes that back: an ordinary
                // store forgets it, and a system store keeps an adopted directory as
                // the fallback a torn record needs.
                let receipt = carried?.receipt;
                if (carried === undefined)
                    try {
                        receipt = saveParkRequest(props.parkIn, plan(false), props.canChange);
                    }
                    catch {
                        /* Stopped before it is stored, this build is lost to later runs. */
                    }
                withdraw = () => {
                    try {
                        if (props.canChange === undefined) {
                            if (receipt !== undefined)
                                node_fs_1.default.unlinkSync(receipt);
                        }
                        else if (carried?.identity !== undefined &&
                            props.canChange(carried.directory) &&
                            parkedIdentity(carried.directory) === carried.identity)
                            node_fs_1.default.writeFileSync(node_path_1.default.join(carried.directory, PUBLISHED_FALLBACK), "", { flag: "wx" });
                    }
                    catch {
                        /* Parked again, the build is adopted and stored by a later run. */
                    }
                };
                props.defer(pending);
                return true;
            }
            try {
                // The launcher parks this build only when its program ends. A run
                // waiting for it would wait that long, so it is published now.
                if (markerProofs !== undefined || admission?.waited() === true)
                    return finish(result, markerProofs !== undefined
                        ? steps
                        : publication(result, props.emitDir, props.emitDir, record, {
                            proven: carried !== undefined,
                        }));
                try {
                    const request = pending.request();
                    if (request !== undefined &&
                        saveParkRequest(props.parkIn, request, props.canChange) !==
                            undefined) {
                        props.onParkRequest?.();
                        return true;
                    }
                }
                catch {
                    /* The caller can still serve its private output. */
                }
                report("not-recorded", "cache-publication-io-or-output-failure", keyOf(readNames(result)));
                return false;
            }
            finally {
                admission?.release();
            }
        };
        /** Remove one parked build by a rename into the store's trash. */
        const discard = (parked) => {
            if (node_fs_1.default.existsSync(parked) &&
                canMoveTree(parked, props.canChange) &&
                !RuntimeTrash_1.RuntimeTrash.retire(parked, directory, props.canChange))
                try {
                    if (canMoveTree(parked, props.canChange))
                        node_fs_1.default.rmSync(parked, { force: true, recursive: true });
                }
                catch {
                    /* Collection owns what cannot be removed now. */
                }
        };
        /** The parked builds under `key`, newest first. */
        const parkedBuilds = (key) => {
            const root = documentOf(key).parked;
            if (props.canChange?.(root) === false)
                return [];
            try {
                return node_fs_1.default
                    .readdirSync(root)
                    .sort()
                    .reverse()
                    .map((name) => node_path_1.default.join(root, name))
                    .filter((parked) => props.canChange?.(parked) !== false);
            }
            catch {
                return [];
            }
        };
        // A parked build of this request is proven now, when it is needed. A
        // caller that runs the program takes its outputs by one rename, as a fresh
        // build would have left them, and stores or parks them again; another
        // caller publishes it. Both cost less than compiling again. A parked build
        // whose inputs have moved since is refused like any other and kept, as a
        // refused record is, since its inputs can return to what it was built
        // from; one older than a build this request adopted or built since goes.
        // Each candidate key holds the builds of other values apart, so a request
        // only meets the parked builds of its own values.
        let hasPublishedFallback = false;
        const tryParked = (fallbackOnly) => {
            if (props.recordParked === undefined)
                return undefined;
            let adopted;
            let carried;
            let receiptRefused = false;
            for (const { key } of candidates) {
                if (adopted !== undefined || receiptRefused)
                    break;
                let published = false;
                for (const parked of parkedBuilds(key)) {
                    if (adopted !== undefined || published) {
                        if (props.canChange === undefined)
                            discard(parked);
                        continue;
                    }
                    let publishedFallback = false;
                    if (props.canChange !== undefined)
                        try {
                            publishedFallback =
                                node_fs_1.default
                                    .lstatSync(node_path_1.default.join(parked, PUBLISHED_FALLBACK), {
                                    throwIfNoEntry: false,
                                })
                                    ?.isFile() === true;
                        }
                        catch {
                            continue;
                        }
                    if (publishedFallback)
                        hasPublishedFallback = true;
                    if (publishedFallback !== fallbackOnly)
                        continue;
                    const job = (() => {
                        try {
                            const jobFile = node_path_1.default.join(parked, "job.json");
                            if (props.canChange !== undefined &&
                                !node_fs_1.default.lstatSync(jobFile).isFile())
                                return undefined;
                            return JSON.parse(node_fs_1.default.readFileSync(jobFile, "utf8"));
                        }
                        catch {
                            return undefined;
                        }
                    })();
                    if (job?.format !== PARKED_FORMAT ||
                        job[proof.field] !== proof.value ||
                        typeof job.emitDir !== "string" ||
                        !node_path_1.default.isAbsolute(job.emitDir) ||
                        job.result?.status !== 0) {
                        // Torn, or left by a format or request this one cannot prove. A
                        // directory still being parked has no job yet; its parker reports
                        // the failure, and only its own build is lost.
                        if (props.canChange === undefined)
                            discard(parked);
                        continue;
                    }
                    try {
                        const outputs = node_path_1.default.join(parked, "outputs");
                        if (!canMoveTree(parked, props.canChange))
                            continue;
                        if (props.defer === undefined && props.parkIn === undefined) {
                            published = finish(job.result, publication(job.result, job.emitDir, outputs, (result) => lift(job.recorded === true
                                ? result
                                : props.recordParked(result, job.state))));
                            // Managed readers retain the parked output because the two
                            // public files can be torn by another publisher.
                            if (published && props.canChange === undefined)
                                discard(parked);
                            if (published && fallbackOnly) {
                                const restored = lookup({ key });
                                if (restored !== "missing" && restored !== undefined)
                                    return restored;
                            }
                            continue;
                        }
                        const result = job.recorded === true
                            ? job.result
                            : props.recordParked(job.result, job.state);
                        const refused = proof.restores(result, job.emitDir);
                        if (refused !== undefined) {
                            report("miss", "parked-input-proof-failed", key, undefined, undefined, refused);
                            continue;
                        }
                        // The run's output directory is empty until a build fills it. The
                        // parked directory moves into the run whole, its outputs take the
                        // output directory's place, and parking again moves both back
                        // without rewriting the job, unless this adoption recorded the
                        // observations it lacked. Each attempt owns a separate carried
                        // path, so a lost claim cannot recover a later attempt's outputs.
                        const moved = `${props.emitDir}.parked-${node_crypto_1.default.randomUUID()}`;
                        const carry = {
                            directory: moved,
                            job: job.recorded === true
                                ? undefined
                                : { ...job, result, recorded: true, state: undefined },
                        };
                        const relocated = relocate(result, job.emitDir, props.emitDir);
                        if (!node_fs_1.default.lstatSync(outputs).isDirectory())
                            continue;
                        let launcherAdoption;
                        let receipt;
                        if (launcherAdopts) {
                            if (!isParkedAddress(directory, parked))
                                continue;
                            const carriedIdentity = parkedIdentity(parked);
                            const outputIdentity = parkedIdentity(outputs);
                            if (carriedIdentity === undefined ||
                                outputIdentity === undefined ||
                                parkedJobKey(job) !== key)
                                continue;
                            launcherAdoption = { key, carriedIdentity, outputIdentity };
                        }
                        if (parkReceiptRun !== undefined) {
                            // If this process is stopped after taking the directory, the
                            // run owner must be able to return it even before outputs move.
                            let saved = false;
                            try {
                                receipt = saveParkRequest(parkReceiptRun, {
                                    outputs: props.emitDir,
                                    parked: parkDestination(key),
                                    carried: moved,
                                    job: carry.job,
                                    launcherAdoption,
                                }, props.canChange);
                                saved = receipt !== undefined;
                            }
                            catch {
                                /* An unreadable receipt directory must leave the build parked. */
                            }
                            if (!saved) {
                                if (!requiresParkReceipt)
                                    continue;
                                receiptRefused = true;
                                break;
                            }
                        }
                        if (props.canChange?.(moved) === false ||
                            props.canChange?.(props.emitDir) === false ||
                            (props.canChange !== undefined &&
                                (node_fs_1.default.lstatSync(moved, { throwIfNoEntry: false }) !== undefined ||
                                    !canMoveTree(parked, props.canChange))) ||
                            (launcherAdoption !== undefined &&
                                (parkedIdentity(parked) !== launcherAdoption.carriedIdentity ||
                                    parkedIdentity(outputs) !== launcherAdoption.outputIdentity)))
                            continue;
                        node_fs_1.default.rmdirSync(props.emitDir);
                        node_fs_1.default.renameSync(parked, moved);
                        node_fs_1.default.renameSync(node_path_1.default.join(moved, "outputs"), props.emitDir);
                        carried = {
                            ...carry,
                            launcherAdoption,
                            receipt,
                            identity: parkedIdentity(moved),
                        };
                        adopted = relocated;
                        report("reused", "parked", key);
                        if (props.parkIn !== undefined)
                            report("parked", undefined, key);
                    }
                    catch {
                        /* Taken by a concurrent run, or unreadable: this run builds. */
                        if (props.canChange?.(props.emitDir) !== false)
                            node_fs_1.default.mkdirSync(props.emitDir, { recursive: true });
                    }
                }
            }
            if (receiptRefused)
                return props.build();
            if (adopted !== undefined) {
                // The adopted build left the store; a run that misses it meanwhile
                // waits until it is stored or parked again rather than compiling.
                if (props.parkIn === undefined || props.defer !== undefined)
                    defer(adopted, lift, undefined, true, carried, undefined, undefined, RuntimeBuildAdmission_1.RuntimeBuildAdmission.tryEnter(lockDir, props.canChange));
                return adopted;
            }
            return undefined;
        };
        const freshParked = tryParked(false);
        if (freshParked !== undefined)
            return freshParked;
        // A fresh parked build may be newer than the record. An adopted launcher
        // build parked after publication is a backup for a torn record/bundle.
        let missing = true;
        for (const candidate of candidates) {
            const reused = lookup(candidate);
            if (reused === "missing")
                continue;
            missing = false;
            if (reused !== undefined)
                return reused;
        }
        if (hasPublishedFallback) {
            const fallback = tryParked(true);
            if (fallback !== undefined)
                return fallback;
        }
        if (missing)
            report("miss", "document-missing", key);
        // One run produces a request at a time. A run that missed while another
        // produced it looks again once that build is stored or parked. A run that
        // waited and still misses has nothing to wait for: the build was not
        // stored, or stored for other variable values. It takes the request only
        // when it is free and otherwise builds at once, so runs that waited
        // together build together instead of one after another.
        const admission = waited
            ? RuntimeBuildAdmission_1.RuntimeBuildAdmission.tryEnter(lockDir, props.canChange)
            : RuntimeBuildAdmission_1.RuntimeBuildAdmission.enter(lockDir, props.canChange);
        if (admission === "retry") {
            report("waited", undefined, key);
            return serve(props, true);
        }
        let handed = false;
        try {
            const previousParked = props.canChange === undefined ||
                (props.defer === undefined && props.parkIn === undefined)
                ? undefined
                : candidates.flatMap(({ key: candidate }) => parkedBuilds(candidate).flatMap((directory) => {
                    const identity = parkedCandidateIdentity(directory);
                    return identity === undefined ? [] : [{ directory, identity }];
                }));
            const result = props.build();
            if (result.status !== 0) {
                report("not-recorded", "producer-failed", key);
                return result;
            }
            // Caller-owned stores retain their eager supersedence. A system store
            // keeps a durable fallback until a complete same-variant replacement is
            // parked. The independently published bundle and record are insufficient.
            const discardSuperseded = () => {
                for (const candidate of new Set([
                    ...candidates.map((entry) => entry.key),
                    keyOf(readNames(result)),
                ]))
                    for (const parked of parkedBuilds(candidate))
                        discard(parked);
            };
            if (props.canChange === undefined)
                discardSuperseded();
            const record = props.recordSteps ??
                ((fresh) => lift(props.record?.(fresh) ?? fresh));
            const markerProofs = props.canChange === undefined || result.emittedSources === undefined
                ? undefined
                : RuntimeProjectMarker_1.RuntimeProjectMarker.capture(props.emitDir, result.emittedSources);
            if (props.defer === undefined && props.parkIn === undefined) {
                finish(result, publication(result, props.emitDir, props.emitDir, record, {
                    markerProofs,
                }));
                return result;
            }
            // What parking needs is taken now, before a step consumes it.
            const parkedState = props.parked?.();
            // The publication releases the lock once the build is findable.
            handed = true;
            defer(result, record, parkedState, false, undefined, previousParked, markerProofs, admission);
            return result;
        }
        finally {
            if (!handed)
                admission?.release();
        }
    }
    /**
     * Directory of a ttsx run where its processes leave park requests
     * ({@link Publication.request}) for the launcher.
     */
    const PARKS_DIRNAME = "parks";
    /** Persist a move before adoption can take output out of the store. */
    function saveParkRequest(runDir, request, canChange) {
        const parks = node_path_1.default.join(runDir, PARKS_DIRNAME);
        if (canChange?.(parks) === false)
            return undefined;
        node_fs_1.default.mkdirSync(parks, { recursive: true });
        // The owner reads requests only after this process stops. A torn write
        // leaves the store untouched because adoption requires this write first.
        const file = node_path_1.default.join(parks, `${process.pid}-${node_crypto_1.default.randomUUID()}.json`);
        node_fs_1.default.writeFileSync(file, JSON.stringify(request), { flag: "wx" });
        return file;
    }
    /**
     * Create the store directory a build writes into, which no build may have
     * created yet: the publications and the pretrace markers both live there. A
     * system cache's run guard must admit it first, and a link in its place
     * refuses it.
     *
     * @param directory The build's selected persistent store.
     * @param canChange Current project and path ownership for a system cache.
     * @returns `"ready"`, or why the directory cannot be written.
     * @evidence contracts/common.md#principled-implementation The guard is consulted before the directory is created, and the created directory's own entry is checked for a link.
     * @evidence contracts/common.md#clear-and-simple-design Publication and the pretrace marker share one preparation rule.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A refused or aliased directory is reported to the caller rather than written through.
     * @evidence contracts/common.md#meaningful-documentation The prose names both writers, the guard and the link refusal.
     * @evidence contracts/portability.md#os-neutral-implementation Native recursive mkdir and lstat, which reports a Windows junction as a link.
     * @evidence contracts/performance.md#efficient-algorithms One guard call, one recursive mkdir and one lstat.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The store can change between builds.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    function prepareDirectory(directory, canChange) {
        if (canChange?.(directory) === false)
            return "refused";
        node_fs_1.default.mkdirSync(directory, { recursive: true });
        return node_fs_1.default.lstatSync(directory).isSymbolicLink() ? "aliased" : "ready";
    }
    RuntimeBuildCache.prepareDirectory = prepareDirectory;
    /**
     * Leave the marker that sends the next build of one identity to trace its
     * resolution before compiling, because an input of this build lies on a
     * device no clock reference covers. A location that refuses the marker is
     * reported through the cache explanation.
     *
     * @param marker The marker path inside the build's store.
     * @param canChange Current project and path ownership for a system cache.
     * @param project The selected project configuration, for the explanation.
     * @evidence contracts/common.md#principled-implementation The store is prepared under the same guard publication uses, and an exclusive create never writes through an existing entry.
     * @evidence contracts/common.md#clear-and-simple-design One writer serves every unreferenced trace proof.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A refused, aliased or failing location is reported, never silently lost.
     * @evidence contracts/common.md#meaningful-documentation The prose states why the marker exists and how a refusal surfaces.
     * @evidence contracts/portability.md#os-neutral-implementation Native exclusive create; an existing marker is the same outcome as a new one.
     * @evidence contracts/performance.md#efficient-algorithms One directory preparation and one empty-file create.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A marker is an effect.
     * @evidence contracts/performance.md#bound-retention-and-release-resources An empty file per identity persists in the store alongside its publications.
     */
    function markPretrace(marker, canChange, project) {
        let reason;
        let detail;
        try {
            const prepared = prepareDirectory(node_path_1.default.dirname(marker), canChange);
            if (prepared === "ready")
                try {
                    node_fs_1.default.writeFileSync(marker, "", { flag: "wx" });
                }
                catch (error) {
                    if (error.code !== "EEXIST")
                        throw error;
                }
            else
                reason =
                    prepared === "refused"
                        ? "pretrace-marker-refused"
                        : "aliased-cache-directory";
        }
        catch (error) {
            reason = "pretrace-marker-unwritable";
            detail = error instanceof Error ? error.message : String(error);
        }
        if (reason !== undefined)
            RuntimeBuildExplanation_1.RuntimeBuildExplanation.report({
                outcome: "not-recorded",
                reason,
                ...(detail === undefined ? {} : { detail }),
                project,
            });
    }
    RuntimeBuildCache.markPretrace = markPretrace;
    /**
     * Perform every park request the processes of a run left in it. The run's
     * owner calls this once no process of the run remains, before the run's
     * directory goes.
     *
     * @param runDir The run's directory.
     * @param store The run's qualified persistent build store.
     * @param canChange Current project and path ownership for a system cache.
     * @evidence contracts/common.md#principled-implementation A system request may move this run's dependency generation or recover a launcher fs carry whose native identities and environment variant match the saved adoption.
     * @evidence contracts/common.md#clear-and-simple-design One listing and one park per request.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A malformed request is skipped; its outputs go with the run.
     * @evidence contracts/common.md#meaningful-documentation The prose states when to call it.
     * @evidence contracts/portability.md#os-neutral-implementation Native readdir and read.
     * @evidence contracts/performance.md#efficient-algorithms One small JSON read and one park per request.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Parking is an effect.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing is retained.
     */
    function parkRequested(runDir, store, canChange) {
        const parks = node_path_1.default.join(runDir, PARKS_DIRNAME);
        if (canChange?.(parks) === false)
            return;
        let names;
        try {
            names = node_fs_1.default.readdirSync(parks);
        }
        catch {
            return;
        }
        for (const name of names)
            try {
                const file = node_path_1.default.join(parks, name);
                if (canChange !== undefined && !node_fs_1.default.lstatSync(file).isFile())
                    continue;
                const request = JSON.parse(node_fs_1.default.readFileSync(file, "utf8"));
                if (typeof request.outputs === "string" &&
                    typeof request.parked === "string" &&
                    node_path_1.default.isAbsolute(request.outputs) &&
                    node_path_1.default.isAbsolute(request.parked))
                    park(request, runDir, store, canChange, true);
            }
            catch {
                /* A torn request leaves its outputs to the run. */
            }
    }
    RuntimeBuildCache.parkRequested = parkRequested;
    /**
     * Perform a park request. A fresh build moves its outputs beside its job. An
     * adopted build already carries a job and moves back to the store whole. A
     * failed move of a fresh build removes its partial parked directory.
     *
     * @param request A request from {@link Publication.request}.
     * @param runDir The build's owning run for a system cache.
     * @param store The build's selected persistent store.
     * @param canChange Current project and path ownership for a system cache.
     * @param recorded Whether the request came from a process's saved plan.
     * @returns Whether the build was parked.
     * @evidence contracts/common.md#principled-implementation Fresh parking writes the job before moving the outputs. Earlier system candidates may retire only once that exact replacement occupies the target and both jobs prove the same environment variant. Replay can confirm an already-committed move. Adoption recovery returns the carried directory whole.
     * @evidence contracts/common.md#clear-and-simple-design One function serves the launcher's own publication and requests left by its program's processes.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A failed move reports false. Managed rollback only attempts removal of a still-qualified directory created by this call. A refused or failed rollback can leave the partial directory for collection.
     * @evidence contracts/common.md#meaningful-documentation The prose states the order and the failure effect.
     * @evidence contracts/portability.md#os-neutral-implementation Native mkdir, write and rename within the cache root's volume.
     * @evidence contracts/performance.md#efficient-algorithms The publication uses a job write and bounded moves. Guarded pruning visits only the captured candidates and scans their current owned trees before mutation.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work Parking is an effect.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The parked directory lives in the store until a request adopts or discards it, or collection removes it.
     */
    function park(request, runDir, store, canChange, recorded = false) {
        let created = false;
        try {
            const replacement = request.carried === undefined ? request.replacement : undefined;
            if (canChange !== undefined &&
                store !== undefined &&
                replacement !== undefined &&
                runDir !== undefined &&
                canChange(runDir) &&
                ownsParkOutput(runDir, request.outputs, recorded) &&
                isFreshParkJob(request) &&
                parkedReplacementCommitted(request, store, canChange)) {
                retirePreviousParked(store, replacement.prior, canChange, request);
                return true;
            }
            if (canChange !== undefined &&
                !canPark(request, runDir, store, canChange, recorded))
                return false;
            if (request.carried !== undefined) {
                // The adopted directory goes back whole; its job is rewritten only
                // when the adoption recorded what the job lacked.
                const outputs = node_path_1.default.join(request.carried, "outputs");
                if (node_fs_1.default.lstatSync(outputs, { throwIfNoEntry: false }) === undefined)
                    node_fs_1.default.renameSync(request.outputs, outputs);
                if (request.job !== undefined) {
                    const job = node_path_1.default.join(request.carried, "job.json");
                    const text = JSON.stringify(request.job);
                    if (canChange === undefined)
                        node_fs_1.default.writeFileSync(job, text);
                    else {
                        const temporary = node_path_1.default.join(request.carried, node_crypto_1.default.randomUUID() + ".job.tmp");
                        const fd = node_fs_1.default.openSync(temporary, "wx");
                        try {
                            try {
                                node_fs_1.default.writeFileSync(fd, text);
                            }
                            finally {
                                node_fs_1.default.closeSync(fd);
                            }
                            node_fs_1.default.renameSync(temporary, job);
                        }
                        finally {
                            if (canChange(request.carried))
                                node_fs_1.default.rmSync(temporary, { force: true });
                        }
                    }
                }
                node_fs_1.default.mkdirSync(node_path_1.default.dirname(request.parked), { recursive: true });
                node_fs_1.default.renameSync(request.carried, request.parked);
                return true;
            }
            if (canChange === undefined)
                node_fs_1.default.mkdirSync(request.parked, { recursive: true });
            else {
                node_fs_1.default.mkdirSync(node_path_1.default.dirname(request.parked), { recursive: true });
                node_fs_1.default.mkdirSync(request.parked);
            }
            created = true;
            node_fs_1.default.writeFileSync(node_path_1.default.join(request.parked, "job.json"), JSON.stringify(request.job));
            node_fs_1.default.renameSync(request.outputs, node_path_1.default.join(request.parked, "outputs"));
            if (canChange !== undefined &&
                store !== undefined &&
                replacement !== undefined &&
                parkedIdentity(node_path_1.default.join(request.parked, "outputs")) ===
                    replacement.outputIdentity)
                retirePreviousParked(store, replacement.prior, canChange, request);
            return true;
        }
        catch {
            if (request.carried !== undefined ||
                (canChange !== undefined &&
                    (!created || !canMoveTree(request.parked, canChange))))
                return false;
            try {
                node_fs_1.default.rmSync(request.parked, { force: true, recursive: true });
            }
            catch {
                /* Collection owns what cannot be removed now. */
            }
            return false;
        }
    }
    RuntimeBuildCache.park = park;
    /** Capture the native directory identity without following a link. */
    function parkedIdentity(directory) {
        try {
            const entry = node_fs_1.default.lstatSync(directory, {
                bigint: true,
                throwIfNoEntry: false,
            });
            if (entry?.isDirectory() && entry.ino !== 0n)
                return entry.dev + ":" + entry.ino;
        }
        catch {
            /* No current identity can authorize retirement. */
        }
        return undefined;
    }
    /** Observe only a parked directory whose job and outputs have both arrived. */
    function parkedCandidateIdentity(directory) {
        try {
            if (!node_fs_1.default.lstatSync(node_path_1.default.join(directory, "job.json")).isFile())
                return undefined;
            const container = parkedIdentity(directory);
            const outputs = parkedIdentity(node_path_1.default.join(directory, "outputs"));
            return container === undefined || outputs === undefined
                ? undefined
                : container + "/" + outputs;
        }
        catch {
            return undefined;
        }
    }
    /** Qualify the exact two-level parked address inside this store. */
    function isParkedAddress(store, directory) {
        const parent = node_path_1.default.dirname(directory);
        return (node_path_1.default.dirname(parent) === store &&
            /^[0-9a-f]{64}\.pending$/.test(node_path_1.default.basename(parent)) &&
            /^\d+-\d+-[0-9a-f-]{36}$/.test(node_path_1.default.basename(directory)));
    }
    /** Let a replay finish retirement only after the exact output was installed. */
    function parkedReplacementCommitted(request, store, canChange) {
        if (!isParkedAddress(store, request.parked) ||
            !canMoveTree(request.parked, canChange))
            return false;
        const job = node_path_1.default.join(request.parked, "job.json");
        const outputs = node_path_1.default.join(request.parked, "outputs");
        return (typeof request.replacement?.outputIdentity === "string" &&
            parkedIdentity(outputs) === request.replacement.outputIdentity &&
            node_fs_1.default.lstatSync(job, { throwIfNoEntry: false })?.isFile() === true &&
            node_fs_1.default.readFileSync(job, "utf8") === JSON.stringify(request.job));
    }
    /** Retire only the observed instances that still occupy their store addresses. */
    function retirePreviousParked(store, prior, canChange, replacement) {
        if (!Array.isArray(prior))
            return;
        const pending = node_path_1.default.dirname(replacement.parked);
        const key = parkedJobKey(replacement.job);
        if (key === undefined || node_path_1.default.basename(pending) !== key + ".pending")
            return;
        for (const candidate of prior)
            try {
                if (typeof candidate?.directory !== "string" ||
                    typeof candidate.identity !== "string" ||
                    candidate.directory === replacement.parked ||
                    node_path_1.default.dirname(candidate.directory) !== pending ||
                    !isParkedAddress(store, candidate.directory) ||
                    !canMoveTree(candidate.directory, canChange) ||
                    parkedCandidateIdentity(candidate.directory) !== candidate.identity ||
                    parkedJobKey(JSON.parse(node_fs_1.default.readFileSync(node_path_1.default.join(candidate.directory, "job.json"), "utf8"))) !== key)
                    continue;
                if (!RuntimeTrash_1.RuntimeTrash.retire(candidate.directory, store, canChange) &&
                    canMoveTree(candidate.directory, canChange) &&
                    parkedCandidateIdentity(candidate.directory) === candidate.identity)
                    node_fs_1.default.rmSync(candidate.directory, { force: true, recursive: true });
            }
            catch {
                /* A replacement has committed; legacy candidates can survive cleanup. */
            }
    }
    /** Recover the exact variant from a producer job's recorded inputs. */
    function parkedJobKey(value) {
        if (typeof value !== "object" || value === null)
            return undefined;
        const job = value;
        if (job.format !== PARKED_FORMAT || job.result?.status !== 0)
            return undefined;
        const proof = typeof job.identity === "string"
            ? "replay\0" + job.identity
            : job.snapshot;
        if (typeof proof !== "string")
            return undefined;
        const inputs = job.result.environmentInputs;
        if (inputs !== undefined &&
            (typeof inputs !== "object" || inputs === null || Array.isArray(inputs)))
            return undefined;
        const entries = [];
        for (const name of Object.keys(inputs ?? {}).sort()) {
            const part = inputs?.[name];
            if (typeof part !== "string" && part !== null)
                return undefined;
            entries.push([name, part]);
        }
        return environmentKey(digest(FORMAT + "\0" + proof), entries);
    }
    /** Bind one build identity to its ordered observations of the environment. */
    function environmentKey(identity, entries) {
        return entries.length === 0
            ? identity
            : digest(identity + "\0" + JSON.stringify(entries));
    }
    /** Check a complete move tree without following linked directories. */
    function canMoveTree(directory, canChange) {
        if (canChange === undefined)
            return true;
        if (!canChange(directory))
            return false;
        try {
            const children = process.platform === "win32"
                ? node_fs_1.default.readdirSync(directory, { withFileTypes: true })
                : (0, readPosixDirectoryEntries_1.readPosixDirectoryEntries)(directory);
            return children.every((child) => {
                const name = child.name.toString();
                return ((!Buffer.isBuffer(child.name) ||
                    Buffer.from(name).equals(child.name)) &&
                    !child.isSymbolicLink() &&
                    (!child.isDirectory() ||
                        canMoveTree(node_path_1.default.join(directory, name), canChange)));
            });
        }
        catch {
            return false;
        }
    }
    /** Qualify the recorded build plan against its original run and store. */
    function canPark(request, runDir, store, canChange, recorded) {
        if (runDir === undefined ||
            store === undefined ||
            !canChange(runDir) ||
            !canChange(request.parked))
            return false;
        const launcherAdoption = recorded ? request.launcherAdoption : undefined;
        if (!ownsParkOutput(runDir, request.outputs, recorded && launcherAdoption === undefined) ||
            (launcherAdoption !== undefined &&
                (request.carried === undefined ||
                    !node_path_1.default.relative(runDir, request.outputs).startsWith("fs" + node_path_1.default.sep))))
            return false;
        if (!isParkedAddress(store, request.parked) ||
            node_fs_1.default.lstatSync(request.parked, { throwIfNoEntry: false }) !== undefined)
            return false;
        if (request.carried !== undefined) {
            const prefix = request.outputs + ".parked-";
            if (typeof request.carried !== "string" ||
                !request.carried.startsWith(prefix) ||
                !/^[0-9a-f-]{36}$/.test(request.carried.slice(prefix.length)) ||
                !canMoveTree(request.carried, canChange))
                return false;
            const jobFile = node_path_1.default.join(request.carried, "job.json");
            if (!node_fs_1.default.lstatSync(jobFile).isFile())
                return false;
            const previous = JSON.parse(node_fs_1.default.readFileSync(jobFile, "utf8"));
            if (previous?.format !== PARKED_FORMAT ||
                (request.job !== undefined &&
                    (typeof request.job !== "object" ||
                        request.job === null ||
                        !("emitDir" in request.job) ||
                        request.job.emitDir !== previous.emitDir)))
                return false;
            const carriedOutput = node_path_1.default.join(request.carried, "outputs");
            const outputsInCarry = node_fs_1.default
                .lstatSync(carriedOutput, {
                throwIfNoEntry: false,
            })
                ?.isDirectory() === true;
            if (launcherAdoption !== undefined &&
                (typeof launcherAdoption?.key !== "string" ||
                    typeof launcherAdoption.carriedIdentity !== "string" ||
                    typeof launcherAdoption.outputIdentity !== "string" ||
                    node_path_1.default.basename(node_path_1.default.dirname(request.parked)) !==
                        launcherAdoption.key + ".pending" ||
                    parkedJobKey(previous) !== launcherAdoption.key ||
                    (request.job !== undefined &&
                        parkedJobKey(request.job) !== launcherAdoption.key) ||
                    parkedIdentity(request.carried) !==
                        launcherAdoption.carriedIdentity ||
                    parkedIdentity(outputsInCarry ? carriedOutput : request.outputs) !==
                        launcherAdoption.outputIdentity))
                return false;
            if (outputsInCarry)
                return true;
        }
        else if (!isFreshParkJob(request))
            return false;
        return canMoveTree(request.outputs, canChange);
    }
    /** Match a fresh plan to the output named by its producer job. */
    function isFreshParkJob(request) {
        return (typeof request.job === "object" &&
            request.job !== null &&
            "format" in request.job &&
            request.job.format === PARKED_FORMAT &&
            "emitDir" in request.job &&
            request.job.emitDir === request.outputs);
    }
    /** Validate the original run-relative source spelling for parking or replay. */
    function ownsParkOutput(runDir, output, recorded) {
        const relative = node_path_1.default.relative(runDir, output);
        if (node_path_1.default.join(runDir, relative) !== output)
            return false;
        const [area, key, generation, ...extra] = relative.split(node_path_1.default.sep);
        return ((!recorded && area === "fs") ||
            (area === "deps" &&
                /^[0-9a-f]{16}$/.test(key ?? "") &&
                /^gen-[0-9a-f]{32}$/.test(generation ?? "") &&
                extra.length === 0));
    }
    const PARKED_FORMAT = "ttsx-runtime-parked-v1";
    /** An adopted launcher build kept as fallback after record publication. */
    const PUBLISHED_FALLBACK = "publication-completed";
    /** A value as a publication step sequence with no step of its own. */
    // eslint-disable-next-line require-yield
    function* lift(value) {
        return value;
    }
    /** Hash encoded input or document bytes with SHA-256. */
    function digest(text) {
        return node_crypto_1.default.createHash("sha256").update(text).digest("hex");
    }
    /** Admit only a nonempty relative descendant coordinate. */
    function safeRelative(name) {
        return (name.length !== 0 &&
            !name.includes("\0") &&
            !node_path_1.default.isAbsolute(name) &&
            node_path_1.default.parse(name).root === "" &&
            node_path_1.default.normalize(name) === name &&
            name !== "." &&
            name !== ".." &&
            !name.startsWith(".." + node_path_1.default.sep));
    }
    /** Move producer-owned output coordinates to the current private run. */
    function relocate(result, previous, current) {
        const { bundledOutputs: _previousBundle, ...producer } = result;
        const prefix = previous + node_path_1.default.sep;
        const move = (output) => {
            // A recorded output spelled below the recorded root is relocated by its
            // spelling; path.relative resolves and folds both paths for each of
            // thousands of outputs, and the result is the same suffix.
            const relative = output.startsWith(prefix)
                ? output.slice(prefix.length)
                : node_path_1.default.relative(previous, output);
            if (!safeRelative(relative))
                throw new Error("runtime provenance escapes its output root");
            return node_path_1.default.join(current, relative);
        };
        return {
            ...producer,
            emittedFiles: result.emittedFiles?.map(move),
            emittedSources: result.emittedSources === undefined
                ? undefined
                : Object.fromEntries(Object.entries(result.emittedSources).map(([output, sources]) => [
                    move(output),
                    sources,
                ])),
            emittedSourceProofFailures: result.emittedSourceProofFailures === undefined
                ? undefined
                : Object.fromEntries(Object.entries(result.emittedSourceProofFailures).map(([output, reason]) => [move(output), reason])),
            stdout: result.stdout.split(previous).join(current),
            stderr: result.stderr.split(previous).join(current),
        };
    }
})(RuntimeBuildCache || (exports.RuntimeBuildCache = RuntimeBuildCache = {}));
//# sourceMappingURL=RuntimeBuildCache.js.map