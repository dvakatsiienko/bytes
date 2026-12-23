import { expect, test } from 'vitest';

import { buildContent } from './content-build.ts';
import { contentSchema } from './content-schema.ts';

test('a field nobody listed stops the run and is named, in the source and in the content', () => {
  expect(() => buildContent({ ...source, phone: '+380' }, NOTE)).toThrow(
    /phone/,
  );
  const nested = {
    ...source,
    experience: [{ ...job, left_because: 'a private reason' }],
  };
  expect(() => buildContent(nested, NOTE)).toThrow(/left_because/);

  const content = buildContent(source, NOTE);
  expect(
    contentSchema.safeParse({ ...content, phone: '+380' }).error?.message,
  ).toMatch(/phone/);
});

test('a hidden name never comes through: swapped, or the run stops', () => {
  const [ first ] = buildContent(source, NOTE).experience;
  expect(first?.bullets).toEqual([ '**Drill** (NDA). Built it.' ]);

  const reworded = {
    ...source,
    experience: [{ ...job, bullets: [ 'Built it for Acme "Oil".' ] }],
  };
  expect(() => buildContent(reworded, NOTE)).toThrow(/found 0 times/);
  const twice = { ...source, status: 'Ask acme' };
  expect(() => buildContent(twice, NOTE)).toThrow(/still shows/);
  const marked = { ...source, status: 'Ask Ac**me**' };
  expect(() => buildContent(marked, NOTE)).toThrow(/still shows/);
});

test('a start date is read from its own section, a month alone starts on its first day', () => {
  expect(buildContent(source, NOTE).years).toEqual([
    { name: 'React', since: '2016-12-01' },
    { name: 'Next.js', since: '2018-05-16' },
  ]);
  expect(() =>
    buildContent(source, NOTE.replace('- React: Dec', '- React: about')),
  ).toThrow(/React/);
});

const NOTE = `# Jobs
- React: Jan 2001 (not this one)
# ⏱️ Tech start dates
- React: Dec 2016 (Web-pal)
- Next.js: 16 May 2018, the day Next.js 6 shipped
# After
- Next.js: Jan 2002
`;
const variant = {
  headline: 'Engineer',
  summary:  'Builds.',
  tagline:  'TypeScript',
};
const job = {
  bullets: [
    '[Drill (NDA)](https://acme.example), built for **Acme** "Oil". Built it.',
  ],
  company: 'Agency',
  dates:   '2022',
  title:   'Engineer',
};
const source = {
  cover:      { apps: [], mission: 'Build.', years: [ 'React', 'Next.js' ] },
  earlier:    [],
  education:  [],
  email:      'a@b.co',
  experience: [ job ],
  languages:  [],
  links:      [
    { label: 'CV website', logo: 'globe.svg', url: 'https://cv.example' },
  ],
  location:   'Ukraine, Kyiv, remote',
  name:       'Dima',
  site_hides: [
    {
      instead: '**Drill** (NDA).',
      text:    '[Drill (NDA)](https://acme.example), built for **Acme** "Oil".',
      words:   [ 'acme' ],
    },
  ],
  skills:       { core: [ 'TypeScript, React' ], peripheral: [] },
  stack_groups: {},
  stack_kinds:  {
    framework: [],
    harness:   [],
    language:  [ 'TypeScript' ],
    ops:       [],
    schema:    [],
    state:     [],
    style:     [],
    ui:        [ 'React' ],
  },
  status:   'Open',
  variants: { frontend: variant, product: variant },
};
