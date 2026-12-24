/**
 * the site's words, from dima's private files on this mac into `src/content.ts`.
 *   node script/content.ts write   makes the file anew
 *   node script/content.ts check   exit 1 when it is behind its source, holds an unlisted field, lacks a picture, or a hidden name is in the repo
 * a machine without the source has nothing to compare: `check` says so and passes.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parse } from 'yaml';
import { z } from 'zod';

import { buildContent, checkDraftNotes } from './content-build.ts';
import { contentSchema, sourceSchema } from './content-schema.ts';

const SOURCE = join(homedir(), 'projects/lookout/cv/cv-source.yaml');
const CAREER_NOTE = join(
  homedir(),
  "Library/Mobile Documents/iCloud~md~obsidian/Documents/Obsidian Dima's Vault/job/my career path.md",
);
const APP = join(import.meta.dirname, '..');
const TARGET = join(APP, 'src/content.ts');

const verb = process.argv[ 2 ];
if (verb !== 'write' && verb !== 'check') {
  console.error('usage: content.ts write | check');
  process.exit(2);
}
if (!existsSync(SOURCE)) {
  console.log('content: no cv-source.yaml on this machine, nothing to compare');
  process.exit(verb === 'check' ? 0 : 1);
}

process.on('uncaughtException', (error) => {
  console.error(
    `content: ${ error instanceof z.ZodError ? z.prettifyError(error) : error.message }`,
  );
  process.exit(1);
});

const sourceText = readFileSync(SOURCE, 'utf8');
checkDraftNotes(sourceText);
const rawSource: unknown = parse(sourceText);
const fresh = buildContent(rawSource, readFileSync(CAREER_NOTE, 'utf8'));

if (verb === 'write') {
  writeFileSync(
    TARGET,
    `// written by script/content.ts from dima's cv source: change a word there, then \`bun run content:write\`
import type { Content } from '../script/content-schema';

export const content: Content = ${ JSON.stringify(fresh, null, 2) };
`,
  );
  execFileSync(join(APP, '../../node_modules/.bin/oxc-polish'), [ TARGET ]);
  console.log('content: written');
} else {
  const { content, ...others } = (await import(TARGET)) as Record<
    string,
    unknown
  >;
  const problems: string[] = [];
  const parsed = contentSchema.safeParse(content);
  if (!parsed.success) problems.push(parsed.error.message);
  if (!isDeepStrictEqual(content, fresh)) {
    problems.push(
      'src/content.ts is behind cv-source.yaml: bun run content:write',
    );
  }
  if (Object.keys(others).length > 0) {
    problems.push(
      `src/content.ts exports more than its content: ${ Object.keys(others).join(', ') }`,
    );
  }
  if (git('diff', '--name-only', 'HEAD', '--', TARGET)) {
    problems.push('src/content.ts is written and not committed');
  }
  const pictures = [
    ...fresh.experience.flatMap((job) => job.logos ?? []),
    ...fresh.earlier.flatMap((job) => job.logos ?? []),
    ...fresh.education.flatMap((school) => school.logos ?? []),
  ].map((file) => `logos/${ file }`);

  for (const file of [
    ...pictures,
    ...fresh.languages.map((language) => `flags/${ language.flag }`),
  ])
    if (!existsSync(join(APP, 'public', file)))
      problems.push(`public/${ file } is missing: copy it from the cv source`);
  const { site_hides } = sourceSchema.parse(rawSource);

  for (const word of site_hides.flatMap((hide) => hide.words)) {
    const hits = git('grep', '--untracked', '-ilF', '-e', word, '--', ':/');
    if (hits) problems.push(`a name the site hides stands in:\n${ hits }`);
  }

  for (const problem of problems) console.error(`content: ${ problem }`);
  if (problems.length > 0) process.exit(1);
  console.log('content: up to date');
}

/** a git hook hands down its own GIT_DIR, and with it `:/` would mean this folder, not the repo */
function git(...argv: string[]) {
  const env = { ...process.env };

  for (const name of Object.keys(env))
    if (name.startsWith('GIT_')) delete env[ name ];
  const { status, stderr, stdout } = spawnSync('git', argv, {
    cwd:      APP,
    encoding: 'utf8',
    env,
  });
  // grep says 1 for «nothing found»
  if (status !== 0 && !(argv[ 0 ] === 'grep' && status === 1))
    throw new Error(`git ${ argv[ 0 ] }: ${ stderr }`);

  return stdout.trim();
}
