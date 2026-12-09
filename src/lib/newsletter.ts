import { getCollection, type CollectionEntry } from 'astro:content';
import { localePath, t, type Lang } from '../i18n/utils';

export type Issue = CollectionEntry<'newsletter'>;

/** https://waspect.jp, from `site` in astro.config.mjs. */
const SITE = import.meta.env.SITE.replace(/\/$/, '');

/** Drafts show in `astro dev` only; every build leaves them out. */
const showDrafts = import.meta.env.MODE === 'development';

/**
 * The URL comes from the send date and edition, so file names do not matter,
 * and a Japanese issue and its English translation share it:
 * /newsletter/2026-12-14-history/ and /en/newsletter/2026-12-14-history/.
 */
export function issueSlug(issue: Issue): string {
  return `${issue.data.date.toISOString().slice(0, 10)}-${issue.data.edition}`;
}

export function issuePath(issue: Issue): string {
  return localePath(issue.data.lang, `/newsletter/${issueSlug(issue)}`);
}

export function issueUrl(issue: Issue): string {
  return `${SITE}${issuePath(issue)}`;
}

export function editionLabel(issue: Issue): string {
  return t(issue.data.lang, `newsletter.edition.${issue.data.edition}`);
}

/** 2026年12月14日(月) / Mon, December 14, 2026 */
export function formatIssueDate(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    timeZone: 'UTC',
  }).format(date);
}

/** Every issue in this build, newest first. Throws if two issues would share a URL. */
export async function getIssues(): Promise<Issue[]> {
  const issues = await getCollection('newsletter', ({ data }) => showDrafts || !data.draft);
  issues.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

  const titles = new Map<string, string>();
  for (const issue of issues) {
    const path = issuePath(issue);
    const other = titles.get(path);
    if (other) throw new Error(`Newsletter issues "${other}" and "${issue.data.title}" share ${path}. Change the date, edition or language of one.`);
    titles.set(path, issue.data.title);
  }
  return issues;
}

/** The same issue in the other language, if it has been written. */
export function findTranslation(issue: Issue, issues: Issue[]): Issue | undefined {
  return issues.find((other) => other.data.lang !== issue.data.lang && issueSlug(other) === issueSlug(issue));
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** CMS fields are plain text: escape them before jp() or any set:html. */
export const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);

/**
 * The issue as plain HTML with absolute URLs, for pasting into the HubSpot
 * email editor. HubSpot adds the unsubscribe link and company address itself.
 */
export function emailHtml(issue: Issue): string {
  const { lang, title, date, lead, takeaway, cover, cover_alt } = issue.data;
  return [
    `<p><strong>${t(lang, 'newsletter.name')} · ${editionLabel(issue)}</strong> ${formatIssueDate(date, lang)}</p>`,
    `<h1>${escapeHtml(title)}</h1>`,
    `<p>${escapeHtml(lead)}</p>`,
    cover && `<p><img src="${escapeHtml(cover)}" alt="${escapeHtml(cover_alt ?? '')}" style="max-width:100%;height:auto"></p>`,
    issue.rendered?.html,
    takeaway && `<h2>${t(lang, 'newsletter.takeaway')}</h2><p>${escapeHtml(takeaway)}</p>`,
    `<p><a href="${issueUrl(issue)}">${t(lang, 'newsletter.web')}</a></p>`,
  ]
    .filter(Boolean)
    .join('\n')
    .replace(/(src|href)="\/(?!\/)/g, `$1="${SITE}/`);
}
