/**
 * Content collections (content data, not configuration).
 *
 * - `projects`: one Markdown file per project in src/content/projects/.
 *   The file name is the slug (/projects/<slug>).
 *
 * profile.json and experience.json are plain JSON imports (single documents,
 * not collections); their shapes are typed by the modules' Props.
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { SHAPES } from './core/wireframe/geometry';

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: () =>
    z.object({
      title: z.string(),
      /** One line, shown in the project list and as the page description. */
      summary: z.string(),
      role: z.string(),
      year: z.string(),
      stack: z.array(z.string()).min(1),
      /** Sort order on the home page (ascending). */
      order: z.number().int(),
      /** e.g. "Live", "In progress", "Archived". */
      status: z.string().optional(),
      links: z
        .object({
          repo: z.url().optional(),
          live: z.url().optional(),
          /** A public write-up, e.g. a launch post (for work that has no public repo or site). */
          announcement: z.url().optional(),
        })
        .default({}),
      /** Cover art: an original wireframe shape (core/wireframe), decorative. */
      art: z.enum(SHAPES),
      /** One line: the result, shown in the list and the case-study header. */
      outcome: z.string(),
      /** Shader colorway for the case-study page (0-3). Defaults to order % 4. */
      colorway: z.number().int().min(0).max(3).optional(),
      draft: z.boolean().default(false),
    }),
});

export const collections = { projects };
