import type { IPluginSourceListing } from "./IPluginSourceListing";
/**
 * The metadata signature of exactly the files a plugin source directory's
 * digest reads (`collectPluginSourceFiles`), each by its path relative to the
 * directory, and whether every stamp in it is separable, or `undefined` when a
 * listed file cannot be stated.
 *
 * A host that proves a plugin source often may keep the digest it read while
 * this signature holds still, as git keeps an index entry, and hand it to
 * `pluginSourceStateHolds` instead of reading every file again: a file added,
 * removed or renamed changes the selected population, while content-write
 * detection relies on the owner's reported metadata and separability premises.
 * The signature itself does not read content or certify arbitrary metadata
 * restoration. What metadata/separability proves is the host's to answer, since
 * only the host owns a clock reference on the filesystem it observes
 * (`evidence`). The file list is ttsc's, so every host signs exactly what the
 * build keys on: `@ttsc/unplugin` keeps a digest per delivery this way, and the
 * capability-resolution cache across processes.
 *
 * A host that can also state a directory's stamps (`listing.directory`) gets
 * the population back as a listing (`IPluginSourceListing`) and may hand it to
 * a later call as `listing.known`. While every directory it records still has
 * its stamps, the population is the recorded one, and the signature is taken
 * from the recorded files' metadata without enumerating any directory, as git's
 * untracked cache skips unchanged directories. A directory whose stamps moved,
 * or that the host cannot state, sends the call back to the full walk.
 *
 * @param directory The plugin source directory, absolute.
 * @param evidence One file's metadata signature and separability, or
 *   `undefined` when it cannot be stated.
 * @param listing A directory's metadata evidence, and an earlier listing to
 *   replay; without it the population is always walked and no listing is
 *   returned.
 * @evidence contracts/common.md#principled-implementation Each selected file's relative path and caller-supplied metadata enter the signature, while all separability flags must hold; absent metadata rejects the proof rather than pretending an unreadable file is unchanged. A replayed listing stands only while every recorded directory's stamps equal the ones taken before its entries were read and the host offers them as separable evidence; a walk records a listing only when the root and every directory were stated that way.
 * @evidence contracts/common.md#clear-and-simple-design The shared file population stays with ttsc while the observing owner supplies filesystem stamps and its clock-based separability judgment; one function walks or replays and both produce the same signature.
 * @evidence contracts/common.md#prohibited-implementation-shortcuts The function does not infer safe reuse from a quiet watcher or a convenient timestamp; the consumer must establish each stamp's separability, and a moved or unstated directory is walked again rather than assumed unchanged.
 * @evidence contracts/common.md#meaningful-documentation Native prose explains selected population changes and why metadata/separability premises and the evidence callbacks belong to the observing host, without equating this signature to content observation, and states when a listing replaces the walk.
 * @evidence contracts/portability.md#os-neutral-implementation Native relative path spelling identifies files in this process; actual filesystem stamp precision, directory-stamp behavior and case capabilities are supplied by the observing owner.
 * @evidence contracts/performance.md#efficient-algorithms A walk lists D directories, invokes the directory callback D times and the file callback F times, and hashes relative-path/metadata-signature JSON bytes. A replay makes D directory and F file callbacks and lists nothing. Callback cost is the observer's work. This function does not read file content.
 * @evidence contracts/performance.md#reuse-equivalent-work A held listing replaces D native enumerations with D metadata requests; the caller owns where the listing is kept.
 * @evidenceExclude contracts/performance.md#bound-retention-and-release-resources Only the returned signature, separability and listing survive; the callbacks' external observation resources remain caller-owned.
 */
export declare function pluginSourceFilesSignature(directory: string, evidence: (file: string) => {
    separable: boolean;
    signature: string;
} | undefined, listing?: {
    /**
     * A directory's metadata signature, or `undefined` when its stamps cannot
     * witness its entries (an unknown device, an unseparable stamp, a
     * failure).
     */
    directory: (directory: string) => string | undefined;
    /** A listing an earlier call returned for this directory. */
    known?: IPluginSourceListing;
}): {
    separable: boolean;
    signature: string;
    listing?: IPluginSourceListing;
} | undefined;
