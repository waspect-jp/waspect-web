/**
 * Netlify's `ignore` step (netlify.toml): exit 0 skips the build, exit 1 runs it.
 *
 * Mashio saves newsletter drafts straight to `main` through Pages CMS. Each
 * production deploy costs 15 Netlify credits, so commits that only touch
 * drafts are skipped: nothing visible changes. A build runs as soon as any
 * other file changes, or an issue is published, edited after publishing or
 * unpublished. Anything unexpected (no previous build, git error) builds.
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ISSUES = /^src\/content\/newsletter\/[^/]+\.md$/;
const UPLOADS = /^public\/uploads\/newsletter\//;

/** True if the Markdown text is an issue marked `draft: true`. */
export function isDraft(markdown) {
  const front = markdown?.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  return /^draft:\s*true\s*$/m.test(front);
}

/**
 * True if every changed file is a newsletter upload or an issue that is a
 * draft now and was a draft (or did not exist) before.
 * `read(ref, path)` returns the file's text at that commit, or null.
 */
export function onlyDraftsChanged(files, read, before, after) {
  return (
    files.length > 0 &&
    files.every(
      (file) =>
        UPLOADS.test(file) ||
        (ISSUES.test(file) && isDraft(read(after, file)) && (read(before, file) === null || isDraft(read(before, file)))),
    )
  );
}

function gitRead(ref, path) {
  try {
    return execFileSync('git', ['show', `${ref}:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { CACHED_COMMIT_REF: before, COMMIT_REF: after } = process.env;
  let skip = false;
  try {
    if (before && after && before !== after) {
      const files = execFileSync('git', ['diff', '--name-only', '--no-renames', before, after], { encoding: 'utf8' }).split('\n').filter(Boolean);
      skip = onlyDraftsChanged(files, gitRead, before, after);
    }
  } catch {
    skip = false;
  }
  console.log(skip ? 'Only newsletter drafts changed: skipping the build.' : 'Building.');
  process.exit(skip ? 0 : 1);
}
