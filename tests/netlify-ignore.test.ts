import { describe, expect, it } from 'vitest';
import { isDraft, onlyDraftsChanged } from '../scripts/draft-changes.mjs';

const issue = (draft: boolean) => `---\ntitle: テスト\nedition: history\ndraft: ${draft}\n---\n\n本文`;
const DRAFT = 'src/content/newsletter/2026-12-14-0900-history.md';
const OTHER = 'src/content/newsletter/2026-12-21-0900-ai-news.md';

/** files: { path: [before, after] }, null meaning the file does not exist at that commit. */
function changed(files: Record<string, [string | null, string | null]>) {
  const read = (ref: string, path: string) => files[path]?.[ref === 'before' ? 0 : 1] ?? null;
  return onlyDraftsChanged(Object.keys(files), read, 'before', 'after');
}

describe('Netlify ignore step (skip builds for newsletter drafts)', () => {
  it('reads draft: true from the front matter only', () => {
    expect(isDraft(issue(true))).toBe(true);
    expect(isDraft(issue(false))).toBe(false);
    expect(isDraft('---\ntitle: x\n---\n\ndraft: true')).toBe(false);
    expect(isDraft(null)).toBe(false);
  });

  it('skips new drafts, edits to drafts and new image uploads', () => {
    expect(changed({ [DRAFT]: [null, issue(true)] })).toBe(true);
    expect(changed({ [DRAFT]: [issue(true), issue(true)], 'public/uploads/newsletter/表紙 1.jpg': [null, 'jpg'] })).toBe(true);
  });

  it('builds when an upload is replaced or deleted, since a published issue may use it', () => {
    expect(changed({ 'public/uploads/newsletter/cover.jpg': ['old', 'new'] })).toBe(false);
    expect(changed({ 'public/uploads/newsletter/cover.jpg': ['old', null] })).toBe(false);
  });

  it('builds when an issue is published, edited after publishing, unpublished or deleted', () => {
    expect(changed({ [DRAFT]: [issue(true), issue(false)] })).toBe(false);
    expect(changed({ [DRAFT]: [issue(false), issue(false)] })).toBe(false);
    expect(changed({ [DRAFT]: [issue(false), issue(true)] })).toBe(false);
    expect(changed({ [DRAFT]: [issue(true), null] })).toBe(false);
  });

  it('builds when anything outside the newsletter drafts changes', () => {
    expect(changed({ [DRAFT]: [null, issue(true)], 'src/pages/[...locale]/index.astro': ['a', 'b'] })).toBe(false);
    expect(changed({ [DRAFT]: [null, issue(true)], [OTHER]: [null, issue(false)] })).toBe(false);
    expect(changed({ '.pages.yml': ['a', 'b'] })).toBe(false);
    expect(changed({})).toBe(false);
  });
});
