/**
 * Finds a sequence of byte patterns, in order, in a stream that arrives in
 * chunks.
 *
 * Each pattern is searched from the end of the previous one's match. Every
 * pushed chunk is searched once, from where the search stands; a match that
 * straddles chunks is found by searching the previous chunk's last
 * `pattern.length - 1` bytes joined with the new chunk's first ones. Chunks are
 * kept as they arrive and joined once by {@link bytes}, so the work grows
 * linearly with the stream instead of with the square of it.
 *
 * @evidence contracts/common.md#principled-implementation A match is reported at its first position at or after the previous match's end, the position a search of the joined stream returns.
 * @evidence contracts/common.md#clear-and-simple-design One object owns one stream's chunks and its search position; framing a protocol belongs to the caller.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No byte is skipped: the boundary window covers every match that starts in one chunk and ends in a later one.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs state the search order, the boundary handling and the cost.
 * @evidence contracts/portability.md#os-neutral-implementation Bytes are compared as bytes, with no encoding or platform assumption.
 * @evidence contracts/performance.md#efficient-algorithms Each byte is searched once per pattern, plus at most 2 * (pattern.length - 1) boundary bytes per chunk; the chunks are joined once.
 * @evidence contracts/performance.md#reuse-equivalent-work The search resumes where the previous chunk left it instead of rescanning the stream.
 * @evidence contracts/performance.md#bound-retention-and-release-resources After the last match, later chunks are neither searched nor kept.
 */
export declare class StreamSequenceSearch {
    private readonly patterns;
    private readonly chunks;
    private length;
    private carry;
    private carryStart;
    private examinedBytes;
    private readonly matches;
    /** @param patterns The patterns to find, in stream order; none is empty. */
    constructor(patterns: readonly Buffer[]);
    /** Whether every pattern has been found. */
    get found(): boolean;
    /** Offsets in the stream where each found pattern starts, in pattern order. */
    get positions(): readonly number[];
    /**
     * Bytes handed to a search so far: at most the stream's length per pattern
     * plus 2 * (pattern.length - 1) per chunk.
     */
    get examined(): number;
    /**
     * Append a chunk and continue the search through it. Ignored once every
     * pattern was found.
     *
     * @evidence contracts/common.md#principled-implementation The boundary window is searched before the chunk, so the first match is reported.
     * @evidence contracts/common.md#clear-and-simple-design One loop advances through the patterns within the chunk.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts A chunk after the last match is dropped, since no position depends on it.
     * @evidence contracts/common.md#meaningful-documentation The summary states the effect and when it is ignored.
     * @evidence contracts/portability.md#os-neutral-implementation Buffer searches only.
     * @evidence contracts/performance.md#efficient-algorithms The chunk is searched from the current position only; at most 2 * (pattern.length - 1) bytes are copied into the boundary window.
     * @evidence contracts/performance.md#reuse-equivalent-work Earlier chunks are not searched again.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The carried tail is at most pattern.length - 1 bytes.
     */
    push(chunk: Buffer): void;
    /**
     * The stream so far, joined once.
     *
     * @evidence contracts/common.md#principled-implementation The chunks are joined in arrival order.
     * @evidence contracts/common.md#clear-and-simple-design One join.
     * @evidence contracts/common.md#prohibited-implementation-shortcuts Every kept byte is returned.
     * @evidence contracts/common.md#meaningful-documentation The summary states the result.
     * @evidence contracts/portability.md#os-neutral-implementation Buffer.concat only.
     * @evidence contracts/performance.md#efficient-algorithms One copy of the stream.
     * @evidenceExclude contracts/performance.md#reuse-equivalent-work The caller reads it once per stream.
     * @evidence contracts/performance.md#bound-retention-and-release-resources The result is the caller's; the search keeps only its chunks.
     */
    bytes(): Buffer;
    /**
     * Carry the last `size` searchable bytes, the carried tail followed by
     * `chunk` from `from`, into the next chunk's boundary window.
     */
    private keep;
}
