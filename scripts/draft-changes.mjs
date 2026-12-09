/**
 * Decides whether a commit range only touched newsletter drafts, for
 * scripts/netlify-ignore.mjs. Kept apart from the CLI so tests can import it.
 */
const ISSUES = /^src\/content\/newsletter\/[^/]+\.md$/;
const UPLOADS = /^public\/uploads\/newsletter\//;

/** True if the Markdown text is an issue marked `draft: true`. */
export function isDraft(markdown) {
  const front = markdown?.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  return /^draft:\s*true\s*$/m.test(front);
}

/**
 * True if every changed file is a new newsletter upload, or an issue that is
 * a draft now and was a draft (or did not exist) before. Replacing or deleting
 * an upload builds, since a published issue may use it.
 * `read(ref, path)` returns the file's text at that commit, or null.
 */
export function onlyDraftsChanged(files, read, before, after) {
  return (
    files.length > 0 &&
    files.every((file) => {
      if (UPLOADS.test(file)) return read(before, file) === null && read(after, file) !== null;
      if (!ISSUES.test(file)) return false;
      const previous = read(before, file);
      return isDraft(read(after, file)) && (previous === null || isDraft(previous));
    })
  );
}
