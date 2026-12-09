/**
 * Checks on the built site in dist/. Run `npm run build` first
 * (or `npm run verify`, which builds and then tests).
 *
 * These guard the things a static marketing site breaks silently:
 * the Netlify Forms contract that feeds HubSpot, internal links,
 * per-page SEO tags, and leaked translation keys.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse, type HTMLElement } from 'node-html-parser';
import { t, type Lang } from '../src/i18n/utils';

const DIST = join(process.cwd(), 'dist');
const SITE = 'https://waspect.jp';
const ROUTES = ['/', '/schools/', '/businesses/', '/kids/', '/about/', '/contact/', '/newsletter/'];
const LOCALIZED = [...ROUTES, ...ROUTES.map((r) => `/en${r}`)];

/**
 * 番狂わせ.ai issues are Markdown files published at /newsletter/<date>-<edition>/
 * (Japanese) or /en/newsletter/<date>-<edition>/ (English). A Japanese and an
 * English issue with the same date and edition are translations of each other.
 * Drafts never reach a build; only `astro dev` shows them.
 */
const NEWSLETTER_DIR = join(process.cwd(), 'src/content/newsletter');
const issues = readdirSync(NEWSLETTER_DIR)
  .filter((f) => f.endsWith('.md'))
  .map((file) => {
    const front = readFileSync(join(NEWSLETTER_DIR, file), 'utf8').split('---')[1] ?? '';
    const field = (name: string) => front.match(new RegExp(`^${name}:\\s*['"]?(.*?)['"]?\\s*$`, 'm'))?.[1] ?? '';
    const lang: Lang = field('lang') === 'en' ? 'en' : 'ja';
    return {
      file,
      lang,
      title: field('title'),
      route: `${lang === 'en' ? '/en' : ''}/newsletter/${field('date').slice(0, 10)}-${field('edition')}/`,
      draft: field('draft') !== 'false',
    };
  });
const twin = (route: string) => (route.startsWith('/en/') ? route.slice(3) : `/en${route}`);
const ISSUE_ROUTES = issues.filter((i) => !i.draft).map((i) => i.route);
const UNTRANSLATED = ISSUE_ROUTES.filter((route) => !ISSUE_ROUTES.includes(twin(route)));

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function routeFile(route: string): string {
  return join(DIST, route, 'index.html');
}

function load(route: string): HTMLElement {
  return parse(readFileSync(routeFile(route), 'utf8'));
}

beforeAll(() => {
  if (!existsSync(routeFile('/'))) {
    throw new Error('dist/ is missing. Run `npm run build` before `npm test` (or use `npm run verify`).');
  }
});

describe('built pages', () => {
  it('exist for every route in both languages, plus the 404 page and sitemap', () => {
    for (const route of LOCALIZED) expect(existsSync(routeFile(route)), route).toBe(true);
    expect(existsSync(join(DIST, '404.html'))).toBe(true);
    expect(existsSync(join(DIST, 'sitemap-index.xml'))).toBe(true);
  });

  it.each(LOCALIZED)('%s has the right lang, one h1, title, description, canonical and hreflang', (route) => {
    const doc = load(route);
    const lang = route.startsWith('/en/') ? 'en' : 'ja';
    expect(doc.querySelector('html')?.getAttribute('lang')).toBe(lang);
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(doc.querySelector('title')?.text.trim()).not.toBe('');
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim()).not.toBe('');
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}${route}`);
    const base = route.replace(/^\/en/, '') || '/';
    expect(doc.querySelector('link[hreflang="ja"]')?.getAttribute('href')).toBe(`${SITE}${base}`);
    expect(doc.querySelector('link[hreflang="en"]')?.getAttribute('href')).toBe(`${SITE}/en${base}`);
    expect(doc.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(`${SITE}/images/og-v2.png`);
  });

  it('ships the Open Graph image', () => {
    expect(existsSync(join(DIST, 'images', 'og-v2.png'))).toBe(true);
  });

  it('lists exactly the indexable bilingual pages with reciprocal sitemap alternates', () => {
    const sitemap = parse(readFileSync(join(DIST, 'sitemap-0.xml'), 'utf8'), { lowerCaseTagName: false });
    const entries = sitemap.querySelectorAll('url');
    expect(entries.map((entry) => entry.querySelector('loc')?.text).sort()).toEqual([...LOCALIZED, ...ISSUE_ROUTES].map((route) => `${SITE}${route}`).sort());
    for (const entry of entries) {
      const route = (entry.querySelector('loc')?.text ?? '').replace(SITE, '');
      if (UNTRANSLATED.includes(route)) {
        expect(entry.querySelectorAll('xhtml\\:link').map((link) => link.getAttribute('href')), route).not.toContain(`${SITE}${twin(route)}`);
        continue;
      }
      const base = route.replace(/^\/en(?=\/|$)/, '') || '/';
      const alternates = entry.querySelectorAll('xhtml\\:link');
      expect(alternates.find((link) => link.getAttribute('hreflang') === 'ja')?.getAttribute('href')).toBe(`${SITE}${base}`);
      expect(alternates.find((link) => link.getAttribute('hreflang') === 'en')?.getAttribute('href')).toBe(`${SITE}/en${base}`);
      expect(load(route).querySelector('meta[name="robots"][content*="noindex"]')).toBeNull();
    }
    expect(readFileSync(join(DIST, 'robots.txt'), 'utf8')).toContain(`Sitemap: ${SITE}/sitemap-index.xml`);
  });

  it('keeps error pages out of the index without canonical or language alternates', () => {
    const doc = parse(readFileSync(join(DIST, '404.html'), 'utf8'));
    expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
    expect(doc.querySelector('link[rel="canonical"]')).toBeNull();
    expect(doc.querySelector('link[hreflang]')).toBeNull();
  });

  it.each(LOCALIZED)('%s includes accessible Analytics choices and a way to change them', (route) => {
    const doc = load(route);
    expect(doc.querySelector('#analytics-consent')?.hasAttribute('hidden')).toBe(true);
    expect(doc.querySelector('#analytics-allow')?.text.trim()).not.toBe('');
    expect(doc.querySelector('#analytics-decline')?.text.trim()).not.toBe('');
    expect(doc.querySelector('button[data-analytics-settings]')).not.toBeNull();
    // Loading Google is conditional on runtime host + consent, never a static tag.
    expect(doc.querySelector('script[src*="googletagmanager.com"]')).toBeNull();
  });

  it.each(LOCALIZED)('%s has no leaked translation keys or undefined values', (route) => {
    const text = load(route).querySelector('body')?.text ?? '';
    expect(text).not.toMatch(/\b(?:home|schools|biz|kids|about|contact|nav|footer|common|meta|notfound|newsletter)\.[a-z0-9]+(?:\.[a-z0-9]+)+\b/);
    expect(text).not.toMatch(/\bundefined\b|\[object Object\]|\bNaN\b/);
  });

  it.each(LOCALIZED)('%s gives every image an alt attribute and points at files that exist', (route) => {
    const doc = load(route);
    for (const img of doc.querySelectorAll('img')) {
      expect(img.hasAttribute('alt'), img.toString().slice(0, 120)).toBe(true);
      const src = img.getAttribute('src') ?? '';
      if (src.startsWith('/')) expect(existsSync(join(DIST, src)), src).toBe(true);
    }
  });

  it.each(LOCALIZED)('%s only links to pages that were built', (route) => {
    const doc = load(route);
    for (const a of doc.querySelectorAll('a[href^="/"]')) {
      const href = (a.getAttribute('href') ?? '').split('#')[0].split('?')[0];
      if (!href) continue;
      const ok = existsSync(join(DIST, href, 'index.html')) || existsSync(join(DIST, href));
      expect(ok, `${route} links to ${href}`).toBe(true);
    }
  });

  it.each(LOCALIZED)('%s keeps the same language inside the page except for the language switch', (route) => {
    const doc = load(route);
    const lang = route.startsWith('/en/') ? 'en' : 'ja';
    const prefix = lang === 'en' ? '/en/' : '/';
    const offenders = doc
      .querySelectorAll('a[href^="/"]')
      // links marked with another hreflang (the Japanese-only newsletter) are deliberate
      .filter((a) => (a.getAttribute('hreflang') ?? lang) === lang)
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => href.startsWith(prefix) === false && !href.startsWith('/images/'))
      // the language switch deliberately points at the other locale
      .filter((href) => (lang === 'en' ? href !== (route.replace(/^\/en/, '') || '/') : href !== `/en${route}`));
    expect(offenders).toEqual([]);
  });
});

describe('newsletter (番狂わせ.ai)', () => {
  it('builds each published issue with a canonical URL, and hreflang only to a translation', () => {
    for (const route of ISSUE_ROUTES) {
      const doc = load(route);
      expect(doc.querySelectorAll('h1'), route).toHaveLength(1);
      expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href'), route).toBe(`${SITE}${route}`);
      expect(doc.querySelector('meta[name="robots"]'), route).toBeNull();
      expect(doc.querySelectorAll('link[hreflang]').length, route).toBe(UNTRANSLATED.includes(route) ? 0 : 3);
      expect(doc.querySelector('form[name="newsletter"] input[name="email"]'), route).not.toBeNull();
    }
  });

  it('switches language to the translation, or to the other archive when there is none', () => {
    for (const route of ISSUE_ROUTES) {
      const lang = route.startsWith('/en/') ? 'en' : 'ja';
      const expected = UNTRANSLATED.includes(route) ? (lang === 'ja' ? '/en/newsletter/' : '/newsletter/') : twin(route);
      expect(load(route).querySelector('header a.nav-link[lang]')?.getAttribute('href'), route).toBe(expected);
    }
  });

  it('never ships drafts, and keeps the editor tools hidden', () => {
    for (const issue of issues.filter((i) => i.draft)) {
      expect(existsSync(routeFile(issue.route)), issue.file).toBe(false);
      expect(readFileSync(routeFile(issue.lang === 'en' ? '/en/newsletter/' : '/newsletter/'), 'utf8'), issue.file).not.toContain(issue.title);
    }
    for (const route of ['/newsletter/', '/en/newsletter/', ...ISSUE_ROUTES]) {
      const doc = load(route);
      const lang = route.startsWith('/en/') ? 'en' : 'ja';
      expect(doc.querySelector('[data-editor-tools]')?.hasAttribute('hidden') ?? true, route).toBe(true);
      expect(doc.text, route).not.toContain(t(lang, 'newsletter.draft'));
    }
  });

  it('only links from issues to pages that were built', () => {
    for (const route of ISSUE_ROUTES) {
      for (const a of load(route).querySelectorAll('a[href^="/"]')) {
        const href = (a.getAttribute('href') ?? '').split('#')[0].split('?')[0];
        if (!href) continue;
        const ok = existsSync(join(DIST, href, 'index.html')) || existsSync(join(DIST, href));
        expect(ok, `${route} links to ${href}`).toBe(true);
      }
    }
  });

  it('is linked from the footer in each language', () => {
    expect(load('/').querySelector('footer a[href="/newsletter/"]')).not.toBeNull();
    expect(load('/en/').querySelector('footer a[href="/en/newsletter/"]')).not.toBeNull();
  });
});

describe('Netlify forms (HubSpot sync contract)', () => {
  const contactRoutes = ['/contact/', '/en/contact/'];

  it.each(contactRoutes)('%s has the contact form with the exact field set', (route) => {
    const form = load(route).querySelector('form[name="contact"]');
    expect(form).not.toBeNull();
    expect(form?.getAttribute('data-netlify')).toBe('true');
    expect(form?.getAttribute('netlify-honeypot')).toBe('bot-field');
    expect(form?.getAttribute('method')?.toUpperCase()).toBe('POST');
    expect(form?.querySelector('input[name="form-name"]')?.getAttribute('value')).toBe('contact');
    expect(form?.querySelector('input[name="bot-field"]')).not.toBeNull();
    const identities = form?.querySelectorAll('input[name="identity"]').map((i) => i.getAttribute('value')).sort();
    expect(identities).toEqual(['business', 'parent', 'school']);
    for (const name of ['name', 'email', 'organization', 'role']) {
      expect(form?.querySelector(`input[name="${name}"]`), name).not.toBeNull();
    }
    expect(form?.querySelector('textarea[name="message"]')).not.toBeNull();
    expect(form?.querySelector('input[name="email"]')?.getAttribute('type')).toBe('email');
  });

  it.each(LOCALIZED)('%s carries the newsletter form in the footer', (route) => {
    const form = load(route).querySelector('form[name="newsletter"]');
    expect(form).not.toBeNull();
    expect(form?.getAttribute('data-netlify')).toBe('true');
    expect(form?.querySelector('input[name="form-name"]')?.getAttribute('value')).toBe('newsletter');
    expect(form?.querySelector('input[name="email"]')?.getAttribute('type')).toBe('email');
    expect(form?.querySelector('input[name="bot-field"]')).not.toBeNull();
  });

  it('matches the fields the HubSpot function reads', () => {
    const fn = readFileSync(join(process.cwd(), 'netlify/functions/submission-created.mjs'), 'utf8');
    for (const field of ['name', 'email', 'organization', 'role', 'message', 'identity']) {
      expect(fn, field).toContain(`data.${field}`);
    }
    expect(fn).toContain("formName === 'contact'");
    expect(fn).toContain("formName === 'newsletter'");
  });

  // A regular function is a public URL; only the event function is limited to verified submissions.
  it('sends to HubSpot only from the submission-created event function', () => {
    const dir = join(process.cwd(), 'netlify/functions');
    const senders = walk(dir)
      .filter((f) => readFileSync(f, 'utf8').includes('api.hsforms.com'))
      .map((f) => relative(dir, f));
    expect(senders).toEqual(['submission-created.mjs']);
  });
});

describe('assets', () => {
  it('does not ship any image larger than 600 KB', () => {
    const big = walk(join(DIST, '_astro'))
      .filter((f) => /\.(webp|jpe?g|png|avif)$/.test(f))
      .filter((f) => statSync(f).size > 600 * 1024)
      .map((f) => relative(DIST, f));
    expect(big).toEqual([]);
  });

  it('no longer references the removed stock photos', () => {
    const html = LOCALIZED.map((r) => readFileSync(routeFile(r), 'utf8')).join('\n');
    expect(html).not.toMatch(/hero-collaboration|classroom-shizuoka|zen-garden|tokyo-skyscraper|wood-joinery|team-whiteboard|ginza-aerial|newspaper-press|student-tablet/);
  });
});
