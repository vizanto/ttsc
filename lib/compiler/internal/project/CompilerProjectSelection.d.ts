import type { ITtscParsedProjectConfig } from "../../../structures/internal/ITtscParsedProjectConfig";
import type { TtscCommonOptions } from "../../../structures/internal/TtscCommonOptions";
/**
 * Share compiler project authority, original argument anchoring and freshness.
 *
 * @evidence contracts/common.md#principled-implementation Members separate observed selection, publication freshness and safe phase guards while native APIs retain compiler validation.
 * @evidence contracts/common.md#clear-and-simple-design One internal identity groups the shared invocation concern; members own their independent boundaries.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No global state, compiler parser replacement or foreign API mutation is introduced.
 * @evidence contracts/common.md#meaningful-documentation Each member documents its selection, lifetime and native diagnostic limits.
 * @evidenceExclude contracts/portability.md#os-neutral-implementation The grouping has no separate native boundary; member operations own native input handling.
 * @evidenceExclude contracts/performance.md#efficient-algorithms The grouping contains no independent algorithm.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work Members own invocation reuse rather than namespace history.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The namespace retains no state or handles.
 */
export declare namespace CompilerProjectSelection {
    /**
     * Resolve one compiler project without rebasing its original argument frame.
     *
     * Validated visible selectors retain their positions beside original response
     * tokens. The existing observed inspector projects those frames for
     * selection; the native producer still receives their original bytes and owns
     * validation. Positional discovery starts at the supplied file until an
     * observed project assignment selects another config. Explicit
     * resolvedProject callers retain their independent API authority.
     * Observations are sequential and do not pin bytes across a later producer.
     *
     * @evidence contracts/common.md#principled-implementation Existing schema occurrence metadata and observed response inspection establish ordered canonical project assignments; one selected config is returned separately from the retained compiler argument cwd.
     * @evidence contracts/common.md#clear-and-simple-design One invocation record carries project, original transport, inspection projection and response observations to build and watch consumers.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Existing compiler metadata and response inspection are reused without a new tokenizer, compiler option parser, path-option rewrite or upstream modification. Explicit resolvedProject remains authoritative.
     * @evidence contracts/common.md#meaningful-documentation Native prose explains order, separate argument anchoring, explicit API authority and non-atomic observation limits.
     * @evidence contracts/portability.md#os-neutral-implementation Native path resolution and existing project identity preserve physical config/root spelling; visible operands use invocation cwd while response operands retain compiler cwd.
     * @evidence contracts/performance.md#efficient-algorithms One ordered merge visits forwarded tokens and visible selectors, followed by one existing projection or response inspection and selected config resolution. Cost includes response bytes and inherited config work; no historical cache is introduced.
     * @evidence contracts/performance.md#reuse-equivalent-work The returned invocation view shares current inspection and project selection across consumers; a new selection rereads response/config state.
     * @evidence contracts/performance.md#bound-retention-and-release-resources Synchronous reads acquire no retained handles. Returned arguments, config and observations belong to the invocation and scale with its expanded inputs.
     */
    function read(options: TtscCommonOptions & {
        file?: string;
        files?: readonly string[];
        tsconfig?: string;
        resolvedProject?: ITtscParsedProjectConfig;
    }): {
        args: string[];
        passthrough: string[];
        compilerArgsCwd: string;
        inspectionError: unknown;
        inspectedArgs: string[];
        observations: Map<string, string>;
        project: ITtscParsedProjectConfig;
        projectGuard: readonly string[];
    };
    /**
     * Reject a changed response generation before a consumer publishes or runs
     * it. This is a sequential reobservation, not an atomic producer snapshot.
     *
     * @evidence contracts/common.md#principled-implementation Current physical/content observations must match every response input admitted by this selection before its consumer proceeds.
     * @evidence contracts/common.md#clear-and-simple-design One loop delegates actual file observation to the existing owner and propagates read failures.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A mismatch rejects stale authority rather than silently recomputing only one consumer or certifying an atomic filesystem snapshot.
     * @evidence contracts/common.md#meaningful-documentation Native prose states generation rejection and the sequential observation limitation.
     * @evidence contracts/portability.md#os-neutral-implementation Existing native physical identity and content observations supply equality without path-case or platform guesses.
     * @evidence contracts/performance.md#efficient-algorithms One observation per distinct response input rereads/hashes its bytes and native metadata; cost follows the admitted population and byte volume.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work A current filesystem observation cannot reuse a historical signature as proof of freshness.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Synchronous observation retains no handle or history; the selection belongs to its caller.
     */
    function assertCurrent(selection: Pick<ReturnType<typeof read>, "observations">): void;
    /**
     * Pin an established project only after the current forwarded frame is safe.
     * A phase may filter or extend argv after context acquisition; it must retain
     * that live payload without letting a final flag satisfy an incomplete
     * scalar.
     *
     * @evidence contracts/common.md#principled-implementation An unchanged observed frame reuses its admitted guard; changed phase arguments receive the existing conservative inspection before the selected project can be pinned.
     * @evidence contracts/common.md#clear-and-simple-design One guard reader preserves live argv and the context's selected project without duplicating option arity or response grammar.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Unsafe frames receive no added project operand and retain native validation; response bytes are reobserved instead of assuming a changed phase still matches acquisition.
     * @evidence contracts/common.md#meaningful-documentation Native prose states the phase mutation and missing-scalar premise.
     * @evidence contracts/portability.md#os-neutral-implementation The existing observed inspector owns native response identity and decoding; selected native paths are returned without slash or case rewriting.
     * @evidence contracts/performance.md#efficient-algorithms A length and token comparison costs current argv text; changed guarded frames add existing response expansion and hashing work proportional to expanded bytes.
     * @evidence contracts/performance.md#reuse-equivalent-work Exact unchanged argv reuses the current selection guard; a different phase frame is inspected independently rather than borrowing its safety proof.
     * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The operation retains no phase history or handles; returned guards remain selection-owned.
     */
    function readGuard(selection: ReturnType<typeof read>, passthrough?: readonly string[]): readonly string[];
}
