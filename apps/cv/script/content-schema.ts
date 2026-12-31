import { z } from 'zod';

/**
 * bytes is public and both files the content comes from are private, so every object here is strict:
 * a field nobody listed stops the run instead of reaching the site.
 */

const kindList = [
  'language',
  'ui',
  'framework',
  'state',
  'style',
  'schema',
  'ops',
  'harness',
] as const;

const url = z.url({ protocol: /^https$/ });
const language = z.strictObject({
  flag:  z.string(),
  level: z.string(),
  name:  z.string(),
});
const app = z.strictObject({
  kind:  z.string(),
  line:  z.string(),
  name:  z.string(),
  stack: z.array(z.string()),
  url:   url.optional(),
});
const entry = z.strictObject({
  bullets: z.array(z.string()).optional(),
  company: z.string(),
  dates:   z.string(),
  logos:   z.array(z.string()).optional(),
  note:    z.string().optional(),
  stack:   z.array(z.string()).optional(),
  title:   z.string(),
  url:     url.optional(),
});
const job = entry.extend({
  companies: z.array(z.strictObject({ name: z.string(), url })).optional(),
});
const school = entry
  .omit({ bullets: true, company: true, stack: true })
  .extend({ institution: z.string() });

/** `cv-source.yaml` whole: what the site never prints is listed too, then left behind by `buildContent` */
const variant = z.strictObject({
  headline: z.string(),
  summary:  z.string(),
  tagline:  z.string(),
});
const draftable = job.extend({
  draft:        z.boolean().optional(),
  /** the mark of the very words dima picked on a board */
  draft_picked: z.string().optional(),
});

export const sourceSchema = z.strictObject({
  cover: z.strictObject({
    apps:  z.array(app),
    /** his own words, a paragraph a line; `{years}` is filled at the read */
    me:    z.array(z.string()).min(1),
    years: z.array(z.string()),
  }),
  earlier:    z.array(draftable),
  education:  z.array(school.extend({ logos_stacked: z.boolean().optional() })),
  email:      z.email(),
  experience: z.array(draftable),
  languages:  z.array(language),
  links:      z.array(z.strictObject({ label: z.string(), logo: z.string(), url })),
  location:   z.string(),
  name:       z.string(),
  site_hides: z.array(
    z.strictObject({
      instead: z.string(),
      text:    z.string(),
      words:   z.array(z.string().min(1)).min(1),
    }),
  ),
  skills: z.strictObject({
    core:       z.array(z.string()),
    peripheral: z.array(z.string()),
  }),
  stack_groups: z.record(z.string(), z.array(z.string())),
  stack_kinds:  z.strictObject(
    Object.fromEntries(
      kindList.map((kind) => {
        return [ kind, z.array(z.string()) ];
      }),
    ) as Record<Kind, z.ZodArray<z.ZodString>>,
  ),
  status:   z.string(),
  variants: z.strictObject({ frontend: variant, product: variant }),
});

/** what the site and its PDF may say, and nothing past it */
export const contentSchema = z.strictObject({
  apps:       z.array(app),
  earlier:    z.array(job),
  education:  z.array(school),
  email:      z.email(),
  experience: z.array(job),
  /** a tool's badge light; a tool with none gets the grey one */
  kinds:      z.record(z.string(), z.enum(kindList)),
  languages:  z.array(language),
  links:      z.array(z.strictObject({ label: z.string(), url })),
  me:         z.array(z.string()).min(1),
  name:       z.string(),
  place:      z.strictObject({
    city:    z.string(),
    country: z.string(),
    mode:    z.string(),
  }),
  role:   z.string(),
  site:   url,
  skills: z.array(
    z.union([
      z.strictObject({ tools: z.array(z.string()) }),
      z.strictObject({ label: z.string(), text: z.string() }),
    ]),
  ),
  status:    z.string(),
  strengths: z.array(z.string()),
  summary:   z.string(),
  tagline:   z.string(),
  years:     z.array(z.strictObject({ name: z.string(), since: z.iso.date() })),
});

export type Content = z.infer<typeof contentSchema>;
export type Kind = (typeof kindList)[ number ];
