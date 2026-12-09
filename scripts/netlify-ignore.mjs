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
import { onlyDraftsChanged } from './draft-changes.mjs';

// quotePath=false keeps Japanese file names unescaped, so the path patterns match.
// The large buffer lets `git show` read uploaded images without failing.
const git = (...args) =>
  execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });

function read(ref, path) {
  try {
    return git('show', `${ref}:${path}`);
  } catch {
    return null;
  }
}

const { CACHED_COMMIT_REF: before, COMMIT_REF: after } = process.env;
let skip = false;
try {
  if (before && after && before !== after) {
    const files = git('diff', '--name-only', '--no-renames', before, after).split('\n').filter(Boolean);
    skip = onlyDraftsChanged(files, read, before, after);
  }
} catch {
  skip = false;
}
console.log(skip ? 'Only newsletter drafts changed: skipping the build.' : 'Building.');
process.exit(skip ? 0 : 1);
