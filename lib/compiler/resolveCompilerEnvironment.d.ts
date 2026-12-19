/**
 * Capture one invocation's environment and explicit content-mapper permission.
 *
 * Omission preserves inherited arguments. An explicit boolean appends its
 * upstream assignment after inherited arguments, keeping their order and cwd.
 * Invalid transport fails instead of discarding inherited choices.
 *
 * @evidence contracts/common.md#principled-implementation A detached environment and ordered JSON argv preserve inherited choices; an explicit boolean assignment has final precedence.
 * @evidence contracts/common.md#clear-and-simple-design One SDK owner captures inherited channels and the optional final assignment; callers own cache selection and child routing.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No process global or compiler behavior is replaced.
 * @evidence contracts/common.md#meaningful-documentation Native prose documents omission, precedence, cwd and invalid transport.
 * @evidence contracts/portability.md#os-neutral-implementation Windows environment names follow their native case-insensitive rule; POSIX names remain exact. JSON preserves argv without shell syntax.
 * @evidence contracts/performance.md#efficient-algorithms Copying visits environment keys; Windows normalization scans them once, and an explicit permission parses and serializes argument bytes once.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Every invocation observes current inherited values; cache owners compare its snapshot.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The detached result transfers to its caller and acquires no handle or history.
 */
export declare function resolveCompilerEnvironment(runExternalCode?: boolean, inherited?: NodeJS.ProcessEnv): NodeJS.ProcessEnv;
