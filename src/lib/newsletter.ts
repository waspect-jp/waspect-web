import { getCollection, type CollectionEntry } from 'astro:content';

export type Issue = CollectionEntry<'newsletter'>;
export type Edition = Issue['data']['edition'];

const SITE = 'https://waspect.jp';

/** Drafts show in `astro dev` only. Netlify never builds them (see scripts/netlify-ignore.mjs). */
const showDrafts = import.meta.env.DEV;

export const EDITION_LABEL: Record<Edition, string> = {
  history: '歴史編',
  'ai-news': 'AIニュース編',
};

/** The URL comes from the send date and edition, so file names do not matter. */
export function issueSlug(issue: Issue): string {
  return `${issue.data.date.toISOString().slice(0, 10)}-${issue.data.edition}`;
}

export function issuePath(issue: Issue): string {
  return `/newsletter/${issueSlug(issue)}/`;
}

export function issueUrl(issue: Issue): string {
  return `${SITE}${issuePath(issue)}`;
}

/** 2026年12月14日(月) */
export function formatIssueDate(date: Date): string {
  return new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(date);
}

/** Issues in this build, newest first. Throws if two issues would share a URL. */
export async function getIssues(): Promise<Issue[]> {
  const issues = await getCollection('newsletter', ({ data }) => showDrafts || !data.draft);
  issues.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

  const titles = new Map<string, string>();
  for (const issue of issues) {
    const slug = issueSlug(issue);
    const other = titles.get(slug);
    if (other) throw new Error(`Newsletter issues "${other}" and "${issue.data.title}" share ${slug}. Change the date or edition of one.`);
    titles.set(slug, issue.data.title);
  }
  return issues;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);

/**
 * The issue as plain HTML with absolute URLs, for pasting into the HubSpot
 * email editor. HubSpot adds the unsubscribe link and company address itself.
 */
export function emailHtml(issue: Issue): string {
  const { title, edition, date, lead, takeaway, cover, cover_alt } = issue.data;
  return [
    `<p><strong>番狂わせ.ai ・ ${EDITION_LABEL[edition]}</strong> ${formatIssueDate(date)}</p>`,
    `<h1>${escapeHtml(title)}</h1>`,
    `<p>${escapeHtml(lead)}</p>`,
    cover && `<p><img src="${escapeHtml(cover)}" alt="${escapeHtml(cover_alt ?? '')}" style="max-width:100%;height:auto"></p>`,
    issue.rendered?.html,
    takeaway && `<h2>中小企業にとっての意味</h2><p>${escapeHtml(takeaway)}</p>`,
    `<p><a href="${issueUrl(issue)}">ウェブで読む</a></p>`,
  ]
    .filter(Boolean)
    .join('\n')
    .replace(/(src|href)="\/(?!\/)/g, `$1="${SITE}/`);
}
