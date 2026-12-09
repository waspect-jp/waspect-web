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
    title: z.string().min(1).max(60),
    edition: z.enum(['history', 'ai-news']),
    date: z.coerce.date(),
    lead: z.string().min(1).max(160),
    // Pages CMS writes empty optional fields as '' or null, so accept both.
    takeaway: z.string().max(300).nullish(),
    // X counts Japanese characters double (280 = 140) and the issue link as 23.
    x_post: z.string().max(120).nullish(),
    cover: z.string().nullish(),
    cover_alt: z.string().nullish(),
    draft: z.boolean().default(true),
  }),
});

export const collections = { newsletter };
