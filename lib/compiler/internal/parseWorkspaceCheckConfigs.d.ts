/**
 * Decode an optional workspace owner, delegated config paths and consulted
 * ownership inputs from a check host.
 *
 * @evidence contracts/common.md#principled-implementation A missing field delegates nothing. Present lists and input keys must be absolute native paths so the receiving cwd cannot select a different project, and each input observation must use one of the host's spellings.
 * @evidence contracts/common.md#clear-and-simple-design The one-shot observation reader and the resident reply reader share this validator for the same three optional fields.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Invalid paths and observations are rejected rather than resolved against an invented origin or treated as unchanged.
 * @evidence contracts/common.md#meaningful-documentation The comment identifies the check host as the producer and every field as optional.
 * @evidence contracts/portability.md#os-neutral-implementation The shared native path classifier admits absolute filesystem paths, including Windows drive and UNC paths. No filesystem access or casing conversion occurs.
 * @evidence contracts/performance.md#efficient-algorithms Validation visits each list and input once and checks strings without copying the config list.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work No past host responses are retained or reused.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The returned record borrows the decoded list and owns no handle or history.
 */
export declare function parseWorkspaceCheckConfigs(value: unknown, owner: unknown, inputs?: unknown): {
    workspaceConfigs?: readonly string[];
    workspaceOwner?: string;
    workspaceInputs?: Readonly<Record<string, string>>;
};
