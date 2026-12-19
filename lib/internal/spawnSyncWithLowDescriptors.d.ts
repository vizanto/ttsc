import { spawnSync } from "node:child_process";
import { OwnedSynchronousProcess } from "./OwnedSynchronousProcess";
import type { SpawnSyncOutputFiles } from "./SpawnSyncOutputFiles";
/**
 * Launch through a fresh shell-free child broker with inherited stdio 0..2.
 *
 * The caller owns stdout/stderr capture files and reconstructs their contents;
 * this operation returns command status and errors through a private report.
 * Its supported broker mode ignores stdin and uses no shell. It does not
 * reproduce arbitrary spawn input or stdio modes. Native initialization or
 * inherited preloads can still allocate descriptors; low numeric descriptor
 * values and successful target launch are not guaranteed. Parsed JSON report
 * fields are trusted after syntax parsing rather than structurally validated.
 * Enabled private tracing observes the broker and target as separate actual
 * primitives, loading the same private observer in the broker. Its root travels
 * in private broker arguments without altering the target environment. Trace
 * loading/write failures leave missing evidence while target results remain
 * unchanged; optional observation adds native IO and metadata/output work.
 *
 * @evidence contracts/common.md#principled-implementation A fresh Node child inherits only descriptors zero through two, opens owned capture files itself and launches the actual argv; its private status report preserves target exit and native error information rather than broker status alone.
 * @evidence contracts/common.md#clear-and-simple-design One broker boundary separates descriptor acquisition from the already loaded parent; caller-owned capture remains external and the private result file carries only status/error metadata.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The isolated broker addresses actual POSIX source-descriptor limits without patching spawn or inventing compiler output; unreadable or syntactically invalid JSON reports become protocol errors, while parsed field shapes are trusted; no shell quoting workaround is introduced.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs distinguish command results from file-backed output and state no-input/no-shell support, with separate acknowledgment tags.
 * @evidence contracts/portability.md#os-neutral-implementation Supported POSIX fallback passes executable and argv without shell syntax; Node opens captures inside the broker. cwd/env configure that broker; argv0, uid/gid, killSignal and timeout are forwarded to its target. Other arbitrary spawn modes are not reconstructed.
 * @evidence contracts/performance.md#efficient-algorithms One broker is attempted and, if its initialization succeeds, it attempts one target. Option/argv/report serialization, report UTF-8 read/JSON parsing and native/env/path work scale with their inputs. Target output remains in caller capture files; temporary report/metadata text and native work have no adapter quota.
 *
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Command spawning and file output have external effects; this owner cannot share them solely because command and argv match.
 *
 * @evidence contracts/performance.md#bound-retention-and-release-resources Child descriptor closure and parent report removal are attempted in finally; failures are suppressed and capture-owner directory cleanup is also best effort. Omitted timeout leaves the broker unbounded; a supplied timeout adds five seconds to its broker option, including timeout zero becoming five seconds here. A timeout signal need not end the process immediately, and forced broker termination does not join every target descendant.
 */
export declare function spawnSyncWithLowDescriptors(command: string, args: readonly string[], options: OwnedSynchronousProcess.CommandOptions, output: SpawnSyncOutputFiles): ReturnType<typeof spawnSync>;
