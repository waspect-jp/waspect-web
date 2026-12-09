# Waspect (和スペクト)

Marketing website for [Waspect](https://waspect.jp): AI × English education
for schools, businesses and families in Japan.

## Stack

- [Astro 6](https://astro.build) (static) + [Tailwind CSS v4](https://tailwindcss.com)
- Japanese (default, `/`) and English (`/en/`) via `src/i18n/`
- [BudouX](https://github.com/google/budoux) for build-time Japanese line breaking
- Images optimized with `astro:assets` (responsive WebP)
- Hosted on [Netlify](https://netlify.com); forms via Netlify Forms, synced to HubSpot
  by the `submission-created` event function (see [DESIGN.md](./DESIGN.md#forms))

See [DESIGN.md](./DESIGN.md) for the design system.
See [ANALYTICS-SEO.md](./ANALYTICS-SEO.md) for Google Analytics, consent,
conversion events and the Search Console migration checklist.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

`npm run build` runs `astro check` (types) and then builds to `dist/`. It
passes `--force` so Astro rebuilds its content cache every time; otherwise a
deleted newsletter issue could stay online when it was the last one.

## Editing copy

All copy lives in `src/i18n/ja.ts` and `src/i18n/en.ts`, keyed identically.
Headings and leads are rendered through `jp()` so Japanese wraps at phrase
boundaries; edit the strings and the breaks follow.

## Newsletter (番狂わせ.ai)

Weekly issues live in `src/content/newsletter/` (schema: `src/content.config.ts`)
and are published at `/newsletter/` (Japanese) and `/en/newsletter/` (English).
An English issue with the same date and edition as a Japanese one is its
translation, and the language switch moves between the two.

- Mashio edits them in [Pages CMS](https://app.pagescms.org) (`.pages.yml`),
  signing in with an email invite, and saves straight to `main`.
- Issues ticked 下書き (draft) are not built: `scripts/netlify-ignore.mjs` skips
  the Netlify build, so drafts cost no credits. Unticking it publishes the issue
  (one production deploy).
- To send it, clone the draft email 「番狂わせ.ai テンプレート（複製して使う）」 in
  HubSpot and fill in the issue's title, lead and URL. The email is short and
  links to the issue; HubSpot adds the unsubscribe link and company address.
- `npm run dev` shows drafts; builds never do.

## License

All rights reserved. © Waspect Inc.
