/**
 * Drive the ttscserver native binary from a node launcher. The launcher is
 * deliberately thin: argument parsing, version banners, and help text are owned
 * by the Go binary so future flags only need to change one layer. The JS side
 * performs the Node-owned setup that depends on package resolution:
 *
 * - Resolve the platform binary,
 * - Ask that binary to interpret the complete invocation before project setup,
 * - Resolve the project TypeScript-Go binary for the native wrapper,
 * - Resolve the project config and materialize the private LSP plugin manifest,
 * - Inject the Node/ttsx helper paths used by disk-backed LSP sidecars,
 * - Inject `--stdio` for nonempty non-meta invocations,
 * - Delegate with inherited stdio and convert a reported POSIX signal to an exit
 *   status. Windows termination has no POSIX signal number.
 *
 * @evidence contracts/common.md#principled-implementation The native host's shared parser resolves the complete original invocation before project reads; its effective cwd/config/binary drive preparation while final caller argv remains intact. A discovered project uses repeated selection and current reload-fingerprint checks before manifest handoff; native metadata dispatch skips preparation and failed implicit config reading leaves discovery without a JS plugin manifest. Native refusal and final status or reported signal propagate, without certifying descendant completion.
 * @evidence contracts/common.md#clear-and-simple-design A private native query supplies effective launch options to Node-owned package preparation. No JavaScript flag parser competes with the Go parser; selection confirmation, snapshots and manifest transport remain private responsibilities beneath this synchronous launcher.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Bounded confirmation addresses real startup filesystem drift and fails explicitly when unstable; native process and environment APIs carry the selected plugins without foreign patching or test-specific branches.
 * @evidence contracts/common.md#meaningful-documentation The native description names setup responsibilities and platform-specific termination meaning; private context/member documentation records ownership with paragraph and tag separation following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation Shared environment merge/removal resolves Windows variable aliases while POSIX names remain exact; native paths and argv avoid shell quoting, and chmod plus signal status are isolated to their supported native platforms.
 * @evidence contracts/performance.md#efficient-algorithms One native launch query parses argv and returns selected option strings before project startup. Startup allows three confirmation attempts, each containing two plugin loads and project-input captures. Native config/source/environment/runtime observations, delegated builds/queries, manifest/argv/result bytes, fingerprint reads and sorted snapshot serialization contribute work beyond plugin counts. Transport keys deduplicate binary/context-mode queries within one capture; attempt count is not a total time or child-count bound.
 * @evidence contracts/performance.md#reuse-equivalent-work Each capture reuses one project-input snapshot per binary/context mode; plugin loader and binary owners supply validated persistent reuse, while confirmation must observe current selection rather than reuse an unchecked snapshot.
 * @evidence contracts/performance.md#bound-retention-and-release-resources The launcher owns the synchronous native query and final host invocation and, when allocated, its manifest disposer in finally. Query output has no independent byte ceiling; the matching native host returns selected argv strings. Startup helpers own their additional native children/files; selected and confirmation maps coexist during an attempt and serialized records have no input-size ceiling here. Disposal failures remain observable and can prevent status return; abnormal interruption does not guarantee cleanup or descendant settlement.
 */
export declare function runTtscserver(argv?: readonly string[]): number;
