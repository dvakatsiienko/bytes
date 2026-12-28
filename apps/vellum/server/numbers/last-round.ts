import { createHash } from 'node:crypto';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

import { inOurNames } from '../../wire/index.ts';
import { copiesOf, inCopies, isScreen } from './copies.ts';
import { withoutNumbers } from './number-screen.ts';

/**
 * Which screens are new or changed since dima saw the last round. The copies hold
 * each screen as it was when the last round went out; before a new one takes their
 * place, what they were is noted. A number that was written in is no change.
 */
export const noteLastRound = async (jobDir: string, round: number) => {
  // an announcement that failed half way and is made again: the copies are this round's by now
  if ((await notedOf(jobDir))?.round === round) return;
  const screens = Object.fromEntries(await copiedScreens(jobDir));
  await writeFile(
    notePath(jobDir),
    `${ JSON.stringify({ screens, round } satisfies z.infer<typeof note>) }\n`,
  );
};

/** in the first round, against the screens as it was announced: what the designer changed under his answers */
export const changesOf = async (
  jobDir: string,
  round: number,
  screens: ReadonlyMap<string, string>,
) => {
  const noted = await notedOf(jobDir);
  const isNoted =
    noted?.round === round && Object.keys(noted.screens).length > 0;
  const before = isNoted
    ? new Map(Object.entries(noted.screens))
    : await copiedScreens(jobDir);
  const changes = new Map<string, 'changed' | 'new'>();
  if (before.size === 0) return changes;

  for (const [ file, html ] of screens) {
    const was = before.get(file);
    if (was === undefined) changes.set(file, 'new');
    else if (was !== bareHash(html)) changes.set(file, 'changed');
  }

  return changes;
};

const notedOf = async (jobDir: string) => {
  try {
    return note.parse(
      JSON.parse(inOurNames(await readFile(notePath(jobDir), 'utf8'))),
    );
  } catch {
    return undefined;
  }
};

const copiedScreens = async (jobDir: string) => {
  const dir = copiesOf(jobDir);
  const names = await readdir(dir).catch(() => []);

  return new Map(
    await Promise.all(
      names.filter(isScreen).map(async (name) => {
        const path = inCopies(join(dir, name));
        const { mtimeMs, size } = await stat(path);
        const stamp = `${ mtimeMs } ${ size }`;
        const known = read.get(path);
        if (known?.stamp === stamp) return [ name, known.hash ] as const;
        const hash = bareHash(await readFile(path, 'utf8'));
        read.set(path, { hash, stamp });

        return [ name, hash ] as const;
      }),
    ),
  );
};
/** the page asks for a job again and again, and its copies change once a round */
const read = new Map<string, { hash: string; stamp: string }>();

const bareHash = (html: string) =>
  createHash('sha1').update(withoutNumbers(html)).digest('hex').slice(0, 12);

const notePath = (jobDir: string) =>
  inCopies(join(copiesOf(jobDir), 'last-round.json'));
const note = z.object({
  screens: z.record(z.string(), z.string()),
  round:   z.number(),
});
