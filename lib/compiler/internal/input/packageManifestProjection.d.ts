import type { CompilerTarget } from "../../../plugin/internal/source/CompilerTarget";
/**
 * Hash the members of a `package.json` that one compiler line reads, or return
 * `undefined` when only the whole text can stand for what it reads.
 *
 * The compiler decodes a manifest's top-level members and ignores every other
 * one (`Parse` in `internal/packagejson` of the TypeScript-Go each compiler
 * target pins). The compiler reads `name`, `version`, `type`, `tsconfig`,
 * `main`, `types`, `typings`, `typesVersions`, `imports`, `exports` and the
 * four dependency maps; 7.1 also reads `typescript`, whose `contentMapper` it
 * runs. Editing `scripts`, `description` or any other member likewise changes
 * nothing a compile reads as package metadata, yet a result proven by the
 * manifest's whole text was compiled again for it. A cached result that read a
 * `package.json` as package metadata may stand for its projection instead:
 * equal projections mean the compiler reads the same manifest. A `package.json`
 * the Program imports as a JSON module is checked and emitted whole, so only
 * its whole text stands for it, and the caller takes no projection of it. A
 * compiler whose decoder is not one a target pins, such as a declared compiler
 * source or an installed line newer than every target, has no member set here,
 * so its caller takes no projection either.
 *
 * The projection names its line before the hash (`7.1:<hex>`), so a replay
 * reads the manifest under the same line's members
 * ({@link packageManifestProjectionHolds}) without being told the line again,
 * and a projection of one line never equals one of another.
 *
 * The projection is syntactic, so no rule of the compiler's decoder is
 * reproduced: it is the raw text of every top-level member whose name is one of
 * those fields in any letter case, in source order, duplicates included. Any
 * edit inside such a member, a reordering of them or a new duplicate changes
 * it; only members the compiler never reads can change without changing it.
 *
 * Text the compiler might decode differently from `JSON.parse` has no
 * projection, so its whole text keeps standing for it: a manifest that is not a
 * JSON object, is not valid UTF-8 or is UTF-16, escapes a surrogate, or nests
 * deeper than the compiler's decoder admits. A change between such a manifest
 * and a projectable one changes the whole text, which the proof compares
 * first.
 *
 * @param bytes The manifest's bytes as read.
 * @param line The compiler line whose pinned decoder read the manifest.
 * @returns `<line>:<hex SHA-256>` under a versioned domain, or `undefined`.
 * @evidence contracts/common.md#principled-implementation The fields are the top-level members the manifest decoder of the producing line's pinned compiler reads, and every occurrence of each is kept verbatim, so equal projections mean equal compiler fields under any duplicate-name, case or escape rule; it stands only for a manifest read as package metadata, never for one the Program lists as a JSON module.
 * @evidence contracts/common.md#clear-and-simple-design One pure function maps bytes and a line to one self-describing projection; recording and replay call the same function.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No member is dropped for a recognized value, no line borrows another line's members, and any text whose decoding could differ from the compiler's falls back to the whole-text hash rather than being projected.
 * @evidence contracts/common.md#meaningful-documentation The prose names each line's fields, their source, the encoding, the syntactic rule and each fallback.
 * @evidence contracts/portability.md#os-neutral-implementation The projection depends only on the bytes and the line, never on the platform or the path.
 * @evidence contracts/performance.md#efficient-algorithms One validation parse and one linear scan of the text, then one hash of the selected members.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A pure hash of the bytes it is given; callers decide when to read them.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Only the projection escapes; the decoded text and member list are call-local.
 */
export declare function packageManifestProjection(bytes: Buffer, line: CompilerTarget.Line): string | undefined;
/**
 * Whether a manifest's bytes still project to a recorded
 * {@link packageManifestProjection}, under the line the projection names.
 *
 * @param bytes The manifest's current bytes.
 * @param projection A projection recorded with a result.
 * @returns False for a projection naming no supported line.
 * @evidence contracts/common.md#principled-implementation The line comes from the recorded projection, so the replay reads exactly the members the producing compiler's decoder read.
 * @evidence contracts/common.md#clear-and-simple-design Every replay of a compiler projection goes through this one comparison.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts A projection of an unknown shape or line holds for nothing, so only the whole text can stand for it.
 * @evidence contracts/common.md#meaningful-documentation The prose names where the line comes from and the unknown-line answer.
 * @evidence contracts/portability.md#os-neutral-implementation The comparison depends only on the bytes and the recorded text.
 * @evidence contracts/performance.md#efficient-algorithms One projection of the bytes and one string comparison.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A pure comparison; callers decide when to read the bytes.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Nothing outlives the call.
 */
export declare function packageManifestProjectionHolds(bytes: Buffer, projection: string): boolean;
/**
 * Hash the top-level members of a `package.json` that one reader reads, or
 * return `undefined` when only the whole text can stand for what it reads.
 *
 * The rule of {@link packageManifestProjection} with the reader's own member
 * names: the raw text of every top-level member whose name, in any letter case,
 * is in `members`, in source order with duplicates, hashed under `domain`, and
 * no projection for text that is not a JSON object, not valid UTF-8, UTF-16,
 * escapes a surrogate or nests too deep. A reader whose decoder is stricter
 * than `JSON.parse` in no other way, and which ignores every other member, may
 * stand for its manifest by this projection.
 *
 * @param bytes The manifest's bytes as read.
 * @param domain The reader's versioned name, which keeps projections of
 *   different member sets apart.
 * @param members The member names the reader reads, lower-cased.
 * @returns A hex SHA-256 under `domain`, or `undefined`.
 * @evidence contracts/common.md#principled-implementation Every occurrence of each named member is kept verbatim, so equal projections under one domain mean equal values of those members under any duplicate-name, case or escape rule.
 * @evidence contracts/common.md#clear-and-simple-design One parser serves every reader; a reader supplies only its domain and member names.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Text whose decoding could differ from `JSON.parse` falls back to the whole text rather than being projected.
 * @evidence contracts/common.md#meaningful-documentation The prose names the shared rule, its parameters and its fallbacks.
 * @evidence contracts/portability.md#os-neutral-implementation The projection depends only on the bytes, never on the platform or the path.
 * @evidence contracts/performance.md#efficient-algorithms One validation parse and one linear scan of the text, then one hash of the selected members.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A pure hash of the bytes it is given; callers decide when to read them.
 * @evidence contracts/performance.md#bound-retention-and-release-resources Only the digest escapes; the decoded text and member list are call-local.
 */
export declare function manifestMemberProjection(bytes: Buffer, domain: string, members: ReadonlySet<string>): string | undefined;
