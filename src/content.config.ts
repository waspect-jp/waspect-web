import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * 番狂わせ.ai newsletter issues, one Markdown file each.
 *
 * Mashio edits these through Pages CMS (see `.pages.yml`, which must list
 * the same fields and limits, so the editor never saves what the build rejects).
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
    // Not length-checked here: drafts are validated too, so a long draft would
    // break every build. X shows its own counter when the post is pasted.
    x_post: z.string().nullish(),
    cover: z.string().nullish(),
    cover_alt: z.string().nullish(),
    draft: z.boolean().default(true),
  }),
});

export const collections = { newsletter };
