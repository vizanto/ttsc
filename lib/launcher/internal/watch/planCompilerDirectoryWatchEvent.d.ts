import type { ProjectInputPathIdentityContext } from "../../../internal/pathIdentity/ProjectInputPathIdentityContext";
import type { CompilerDirectoryWatchEventPlan } from "./CompilerDirectoryWatchEventPlan";
import { CompilerTrackedFilesIndex } from "./CompilerTrackedFilesIndex";
/**
 * Plan one compiler-directory event without relying on backend timing.
 *
 * A named content change of a tracked file is a candidate on every platform. On
 * POSIX the file has a watcher of its own too, and either can miss what the
 * other hears: on macOS a directory watch has heard a config edit its file
 * watch never delivered. Both are decided from the bytes
 * (`WatchTopology.compilerChangesToReport`), so the first to see the edit
 * reports it once. A named rename selects the surviving file for rearming; an
 * unnamed event conservatively selects every surviving tracked input below the
 * watch root as a change candidate and for non-Windows rearming. The caller
 * verifies actual content/owner movement before reporting; an event alone does
 * not prove inode replacement. Windows has no per-file watchers here. A named
 * event for an untracked path refreshes membership only when that path could
 * move it (namedEventMayMoveMembership); a write the compiler never reads costs
 * no listing. Neither does a file the current program emits (`outputFiles`), as
 * tsc's watch passes over the files its program emitted: the build writes them,
 * and a listing after every build bought nothing (samchon/ttsc#1954).
 *
 * On Windows and Linux, a named `change` of an untracked file that still exists
 * lists only when the name rules would and the file changed since the listing
 * behind the current membership started (`listedAsItIs`). Their backends,
 * ReadDirectoryChangesW and inotify through `fs.watch`, deliver an entry's
 * appearance, removal or move as `rename`, and a merged notification keeps one,
 * so a bare `change` names content or metadata. Windows updates a file's
 * last-access time when a process reads it and reports that as `change`: one
 * compiler reading the files a sibling project's watch covers made that watch
 * list its whole Program again, project after project (samchon/ttsc#2015,
 * samchon/ttsc#2018). A read moves neither the modification nor the change
 * time, while a write, a copy and a permission change move the change time, so
 * every real change still lists as before, including one to a file a build
 * imported and then threw before reporting. A `change` of a directory lists on
 * Linux, whose per-directory backend hears its entries no other way, and not on
 * Windows, whose recursive backend reports them. macOS keeps the name rules:
 * its FSEvents stream can report a file copied in as `change`, and other
 * platforms' backends are not known to separate the two.
 *
 * Native case observations belong to `identities`, shared with the caller's
 * reconciliation or created fresh here. An exact indexed member is preferred; a
 * missing key conservatively routes eligible lexical aliases without merging
 * stored members. `platform` controls rearming, not filesystem case policy.
 *
 * @evidence contracts/common.md#principled-implementation A named tracked survivor is a content candidate; absent localization requires conservative coverage and membership refresh, while POSIX inode replacement additionally rearms per-file watches. A named untracked path refreshes membership when it holds members, is a directory a backend may not descend into, or carries a name the compiler or a member-proven mapper can read; an output the current program emits is not one, as in tsc's watch. On Windows and Linux, whose backends report structure as rename, a content event of an untracked file refreshes only when its modification or change time is at or after, or within the file time's granularity slack before (`changedBeforeRead`), the start of the listing behind the current membership, since a read moves neither time and every write moves the change time; a Windows directory's content event lists nothing because its recursive backend reports the entries; macOS can report a copy as change, so other platforms keep the name rules.
 * @evidence contracts/common.md#clear-and-simple-design Candidate selection precedes independent refresh/rearm policy with no backend-timing simulation.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts Actual tracked membership and existence qualify candidates instead of treating every notification as an edit or guessing missing filenames.
 * @evidence contracts/common.md#meaningful-documentation Native paragraphs explain directory-only events, replacement and unnamed notifications following the documentation skill.
 * @evidence contracts/portability.md#os-neutral-implementation The identity context selects path grammar and compatible indexes. The event platform selects backend policy; lexical key and conservative fallback matching use native parent-directory case observations, retaining sensitive and unknown names as distinct stored inputs.
 * @evidence contracts/performance.md#efficient-algorithms An indexed surviving hit avoids F-member traversal after delegated lexical key work. With an optional caller-owned `trackedIndex`, untracked ASCII events avoid scanning F tracked members for alias matching, ancestor containment, member-free output checks and extension lookup, checking only indexed ASCII buckets plus non-ASCII entries; without it, non-hit branches fall back to scanning F borrowed values. `namedEventMayMoveMembership` runs at most once per event, and `createdDirectory` tests directory kind before membership rules. One transaction shares repeated case observations and lexical key prefixes within the decision.
 * @evidence contracts/performance.md#reuse-equivalent-work The supplied reconciliation context shares equivalent parent-directory capability observations across key construction and candidate classification, and an optional caller-owned `trackedIndex` reuses pre-indexed tracked-file lookup tables across events for one immutable membership; standalone decisions start fresh observations rather than historical case assumptions.
 *
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources The planner borrows tracked membership and any optional caller-owned index, returning invocation-local candidates without retaining a watcher, historical event population or independent resident cache.
 */
export declare function planCompilerDirectoryWatchEvent(input: {
    changed?: string;
    /**
     * When an existing path's content or metadata last changed, in epoch
     * milliseconds; absent, content events fall to the name rules.
     */
    contentChangedAt?(location: string): number | undefined;
    event: string;
    exists(location: string): boolean;
    /**
     * Whether an existing path is a directory; absent, every existing untracked
     * path refreshes membership, the conservative answer.
     */
    isDirectory?(location: string): boolean;
    /**
     * What an existing directory holds now (`inspectCreatedDirectory`); absent,
     * every directory that may need a listing gets one.
     */
    inspectDirectory?(location: string, extensions: ReadonlySet<string>, mapped?: readonly string[]): {
        directories: string[];
        holds: boolean;
    };
    identities?: ProjectInputPathIdentityContext;
    location: string;
    /**
     * Suffixes the configured content mappers admit, in lower case. A current
     * member shows an admitted extension only after its first file was listed.
     */
    mapped?: readonly string[];
    /** The files the current program emits, keyed as `trackedFiles` is. */
    outputFiles?: ReadonlyMap<string, string>;
    /**
     * Output directories and files the options fix, such as `outDir`. The
     * compiler excludes them from its roots, so nothing created below one that
     * holds no member moves membership.
     */
    outputs?: Iterable<string>;
    platform: NodeJS.Platform;
    /**
     * When the earliest compiler listing behind the current membership started,
     * in epoch milliseconds; absent, content events fall to the name rules.
     */
    readSince?: number;
    trackedFiles: ReadonlyMap<string, string>;
    /** Optional caller-owned index of `trackedFiles` for O(1) untracked rejection. */
    trackedIndex?: CompilerTrackedFilesIndex.Index;
}): CompilerDirectoryWatchEventPlan;
/**
 * Whether a path whose content or metadata last changed at `changedAt` was read
 * as it is by a read that started at `since`, both in epoch milliseconds.
 *
 * File times are as coarse as their filesystem records them, so a write just
 * after the read started can carry an earlier time. A time of whole seconds may
 * come from FAT's two-second or another filesystem's one-second granularity,
 * and keeps two seconds of slack. A time with a sub-second part proves a finer
 * one; its slack covers only the coarse kernel clock some filesystems stamp
 * with. Both times come from the same clock, which a filesystem served by
 * another machine with a skewed clock does not guarantee.
 *
 * @evidence contracts/common.md#principled-implementation The slack follows the granularity the file time itself shows; every time that cannot prove the read saw it answers that it changed.
 * @evidence contracts/common.md#clear-and-simple-design One comparison serves every caller deciding from a read's start.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts No platform or filesystem name decides the slack; a time that cannot prove the read saw the write keeps the coarse slack.
 * @evidence contracts/common.md#meaningful-documentation The comment states both slacks, what selects them and the shared-clock assumption.
 * @evidence contracts/portability.md#os-neutral-implementation Granularity is read from the time, not assumed from the platform.
 * @evidenceExclude contracts/performance.md#efficient-algorithms A constant comparison.
 * @evidenceExclude contracts/performance.md#reuse-equivalent-work A constant comparison.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Retains nothing.
 */
export declare function changedBeforeRead(changedAt: number | undefined, since: number): boolean;
