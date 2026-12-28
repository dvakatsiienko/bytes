import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { countNow } from '../src/lib/years.ts';
import type { Content } from './content-schema.ts';

/** every word of the pdf in the order a program reads it: a title a program can know, then all that is under it */
export const paperWords = (
  content: Content,
  now: ReturnType<typeof countNow>,
) => {
  const { place, years } = now;
  const jobs = content.experience.map((job) => jobWords(job));

  return [
    content.name,
    content.role,
    content.tagline,
    content.status,
    content.email,
    ...content.links.map((link) => bare(link.url)),
    bare(content.site),
    'Me',
    content.summary,
    'Facts',
    'Location',
    `${ content.place.country }, ${ place }`,
    ...content.languages.flatMap(({ level, name }) => [ name, level ]),
    ...years.flatMap(({ count, name }) => [ name, `${ count } years` ]),
    'Skills',
    ...content.skills.flatMap((skill) =>
      'tools' in skill ? skill.tools : [ `${ skill.label }: ${ skill.text }` ],
    ),
    'Strengths',
    ...content.strengths.map(plain),
    'Experience',
    ...jobs.slice(0, FIRST_SHEET).flat(),
    '2 / 2',
    `${ content.name } / ${ content.role }`,
    ...jobs.slice(FIRST_SHEET).flat(),
    'Earlier',
    ...content.earlier.flatMap((job) => jobWords(job, true)),
    'Education',
    ...content.education.flatMap((school) => [
      school.dates,
      school.institution,
      ...(school.note
        ? [ '/', school.title, plain(school.note) ]
        : [ school.title ]),
    ]),
  ];
};

/** every address the pdf leads to, in the order they are read */
export const paperLinks = (content: Content) => {
  const inText = (...texts: (string | undefined)[]) =>
    texts.flatMap((text = '') =>
      [ ...text.matchAll(/\]\((.+?)\)/g) ].flatMap(([ , url ]) => url ?? []),
    );

  return [
    `mailto:${ content.email }`,
    ...content.links.map((link) => link.url),
    content.site,
    ...[ ...content.experience, ...content.earlier ].flatMap((job) => [
      ...(job.companies?.map((company) => company.url) ??
        [ job.url ?? [] ].flat()),
      ...inText(job.note, ...(job.bullets ?? [])),
    ]),
    ...content.education.flatMap((school) => [
      ...[ school.url ?? [] ].flat(),
      ...inText(school.note),
    ]),
  ];
};

/** what the printed pdf says and the page of `now` no longer does: a year that passed, the clock that moved */
export const behindOf = (printed: Now, now: Now) => {
  const page = linesOf(now);
  const pdf = linesOf(printed);

  return page.flatMap((line, index) =>
    line === pdf[ index ]
      ? []
      : [ `the pdf says «${ pdf[ index ] ?? '' }», the page «${ line }»` ],
  );
};

const linesOf = ({ place, years }: Now) => [
  place,
  ...years.map(({ count, name }) => `${ name } ${ count } years`),
];

type Now = ReturnType<typeof countNow>;

export const wordsHash = (content: Content) => hash(JSON.stringify(content));
export const fileHash = (path: string) => hash(readFileSync(path));

const hash = (data: Buffer | string) => {
  return createHash('sha256').update(data).digest('hex').slice(0, 16);
};

/** how many jobs stand on the first sheet */
export const FIRST_SHEET = 4;

/** the narrow column writes the dates over the name */
const jobWords = (job: Content[ 'experience' ][ number ], isUnderDates = false) => {
  const company =
    job.companies?.map(({ name }) => name).join(', ') ?? `${ job.company } /`;

  return [
    ...(isUnderDates
      ? [ job.dates, company, job.title ]
      : [ company, job.title, job.dates ]),
    ...(job.note ? [ plain(job.note) ] : []),
    ...(job.bullets ?? []).map(plain),
    ...(job.stack ?? []),
  ];
};

const bare = (url: string) => url.replace(/^https:\/\/(www\.)?/, '');
const plain = (text: string) => {
  return text.replaceAll('**', '').replaceAll(/\[(.+?)\]\(.+?\)/g, '$1');
};
