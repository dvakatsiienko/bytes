import { createHash } from 'node:crypto';

import type { Content } from './content-schema.ts';
import { contentSchema, sourceSchema } from './content-schema.ts';

/** the site's words, out of `cv-source.yaml` and the start dates in the career note */
export const buildContent = (
  rawSource: unknown,
  careerNote: string,
): Content => {
  const source = sourceSchema.parse(rawSource);
  const { headline, summary, tagline } = source.variants.product;
  const [ country, city, mode, ...rest ] = source.location.split(', ');
  const site = source.links.find((link) => link.label === SITE_LINK)?.url;
  if (!country || !city || !mode || rest.length > 0) {
    throw new Error(
      `location: expected «country, city, mode», got «${ source.location }»`,
    );
  }
  if (!site) throw new Error(`links: no «${ SITE_LINK }»`);

  const content = {
    apps:      source.cover.apps,
    earlier:   source.earlier,
    education: source.education.map((school) =>
      without(school, 'logos_stacked'),
    ),
    email:      source.email,
    experience: source.experience,
    kinds:      Object.fromEntries(
      Object.entries(source.stack_kinds).flatMap(([ kind, tools ]) => {
        return tools.map((tool) => [ tool, kind ]);
      }),
    ),
    languages: source.languages,
    links:     source.links
      .filter((link) => link.label !== SITE_LINK)
      .map(({ label, url }) => ({ label, url })),
    mission:   source.cover.mission,
    name:      source.name,
    place:     { city, country, mode },
    role:      headline,
    site,
    skills:    source.skills.core.map(skillLine),
    status:    source.status,
    strengths: source.skills.peripheral,
    summary,
    tagline,
    years:     source.cover.years.map((name) => {
      return { name, since: startDate(careerNote, name) };
    }),
  };

  // a draft is weighed in the words the site says, so what stands for a hidden name counts too
  const said = hide(content, source.site_hides) as typeof content;

  return contentSchema.parse({
    ...said,
    earlier:    said.earlier.map(settled),
    experience: said.experience.map(settled),
  });
};

/** a draft that is only a comment would slip through: every such comment needs its `draft: true` */
export const checkDraftNotes = (yaml: string) => {
  const notes = yaml.match(/#\s*draft\b/gi)?.length ?? 0;
  const marks = yaml.match(/^[\s-]*draft: true\b/gm)?.length ?? 0;
  if (notes > marks)
    throw new Error(
      `${ notes } comments call a job a draft, ${ marks } jobs carry \`draft: true\``,
    );
};

/** every text the source keeps off the site is swapped; one that no longer matches, or a word that survives, stops the run */
const hide = (content: object, hides: readonly Hide[]): unknown => {
  let json = JSON.stringify(content);

  for (const { instead, text } of hides) {
    const parts = json.split(inJson(text));
    if (parts.length !== 2) {
      throw new Error(
        `site_hides: «${ instead }» replaces a text found ${ parts.length - 1 } times, expected once`,
      );
    }
    json = parts.join(inJson(instead));
  }
  const said = json.replaceAll('**', '').toLowerCase();

  for (const { instead, words } of hides) {
    if (words.some((word) => said.includes(inJson(word).toLowerCase()))) {
      throw new Error(`site_hides: a word of «${ instead }» still shows`);
    }
  }

  return JSON.parse(json);
};

const inJson = (text: string) => JSON.stringify(text).slice(1, -1);

/** a draft goes to the site only in the words he picked: once one of them changes, its mark is another */
const settled = ({ draft, draft_picked: picked, ...job }: Draftable) => {
  const mark = createHash('sha256')
    .update(JSON.stringify(job))
    .digest('hex')
    .slice(0, 8);
  if (draft && picked !== mark) {
    throw new Error(
      `«${ job.company }» is a draft in words dima has not picked; once he has: draft_picked: "${ mark }"`,
    );
  }

  return job;
};

const without = (entry: object, key: string) => {
  return Object.fromEntries(
    Object.entries(entry).filter(([ name ]) => name !== key),
  );
};

const skillLine = (line: string) => {
  const [ label, ...rest ] = line.split(': ');
  const text = rest.join(': ');

  return label && text ? { label, text } : { tools: line.split(', ') };
};

/** «- React: Dec 2016 (…)» or «- Next.js: 16 May 2018, …», under the note's one heading; a month alone starts on its first day */
const startDate = (careerNote: string, name: string) => {
  const section =
    careerNote.split(/^# .*Tech start dates.*$/m)[ 1 ]?.split(/^# /m)[ 0 ] ?? '';
  const line = section.split('\n').find((row) => row.startsWith(`- ${ name }: `));
  const [ , day = '1', month = '', year ] =
    line?.match(/: (?:(\d{1,2}) )?([A-Z][a-z]{2}) (\d{4})\b/) ?? [];
  const monthNumber = MONTHS.indexOf(month) + 1;
  if (!year || monthNumber === 0)
    throw new Error(`the career note has no start date for ${ name }`);

  return `${ year }-${ String(monthNumber).padStart(2, '0') }-${ day.padStart(2, '0') }`;
};

const SITE_LINK = 'CV website';
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

type Draftable = ReturnType<typeof sourceSchema.parse>[ 'experience' ][ number ];

interface Hide {
  instead: string;
  text:    string;
  words:   string[];
}
