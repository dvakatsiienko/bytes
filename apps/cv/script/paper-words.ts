import { createHash } from 'node:crypto';

import type { countNow } from '../src/lib/years.ts';
import type { Content } from './content-schema.ts';

/** every word of the pdf, sheet by sheet, in the order a program reads it */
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
    '01Me',
    content.summary,
    '02Experience',
    ...jobs.slice(0, FIRST_SHEET).flat(),
    '03Facts',
    'Location',
    `${ content.place.country }, ${ place }`,
    ...content.languages.flatMap(({ level, name }) => [ name, level ]),
    ...years.flatMap(({ count, name }) => [ name, `${ count } years` ]),
    '04Skills',
    ...content.skills.flatMap((skill) =>
      'tools' in skill ? skill.tools : [ `${ skill.label }: ${ skill.text }` ],
    ),
    '05Strengths',
    ...content.strengths.map(plain),
    '1 / 2',
    `${ content.name } / ${ content.role }`,
    '02Experience',
    ...jobs.slice(FIRST_SHEET).flat(),
    '06Earlier',
    ...content.earlier.flatMap((job) => jobWords(job, true)),
    '07Education',
    ...content.education.flatMap((school) => [
      school.dates,
      school.institution,
      ...(school.note
        ? [ '/', school.title, plain(school.note) ]
        : [ school.title ]),
    ]),
    '2 / 2',
  ];
};

/** every address the pdf leads to */
export const paperLinks = (content: Content) => {
  const texts = [
    ...[ ...content.experience, ...content.earlier ].flatMap((job) => [
      ...(job.bullets ?? []),
      job.note ?? '',
    ]),
    ...content.education.map((school) => school.note ?? ''),
  ].join('\n');

  return [
    `mailto:${ content.email }`,
    content.site,
    ...content.links.map((link) => link.url),
    ...[ ...content.experience, ...content.earlier ].flatMap(
      (job) => job.companies?.map((company) => company.url) ?? job.url ?? [],
    ),
    ...content.education.flatMap((school) => school.url ?? []),
    ...[ ...texts.matchAll(/\]\((.+?)\)/g) ].flatMap(([ , url ]) => url ?? []),
  ];
};

export const wordsHash = (content: Content) => {
  return createHash('sha256')
    .update(JSON.stringify(content))
    .digest('hex')
    .slice(0, 16);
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
