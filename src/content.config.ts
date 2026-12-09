import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * 番狂わせ.ai newsletter issues, one Markdown file each.
 *
 * Mashio edits these through Pages CMS (see `.pages.yml`, which must list
 * the same fields). The schema is the contract: a missing or overlong field
 * fails the build instead of shipping a half-formatted issue.
 */
const newsletter = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/newsletter' }),
  schema: z.object({
    // An English issue with the same date and edition is the Japanese issue's translation.
    lang: z.enum(['ja', 'en']).default('ja'),
    title: z.string().min(1).max(80),
    edition: z.enum(['history', 'ai-news']),
    date: z.coerce.date(),
    lead: z.string().min(1).max(240),
    // Pages CMS writes empty optional fields as '' or null, so accept both.
    takeaway: z.string().max(400).nullish(),
    x_post: z.string().nullish(),
    cover: z.string().nullish(),
    cover_alt: z.string().nullish(),
    draft: z.boolean().default(true),
  })
  // X allows 280, counts Japanese characters double and the issue link as 23.
  .refine(({ lang, x_post }) => (x_post ?? '').length <= (lang === 'ja' ? 120 : 250), {
    message: 'Too long for X with the link: at most 120 characters in Japanese, 250 in English.',
    path: ['x_post'],
  }),
});

export const collections = { newsletter };
