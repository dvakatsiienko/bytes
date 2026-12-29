import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import {
  claimPush,
  markAsks,
  readAsks,
  readDesign,
  readDesignLog,
} from './index.ts';

/** a design of a build before, as it lies in `old-names/`, and the same as a later build leaves it: the list's file and its key, the log's key, a pin */
const designIn = (isLater: boolean) => {
  const design = join(mkdtempSync(join(tmpdir(), 'vellum-forms-')), 'shop');
  cpSync(join(import.meta.dirname, '../old-names/jobs/shop'), design, {
    recursive: true,
  });
  if (!isLater) return design;
  change(design, 'asks.json', (text) =>
    text.replace('"asks":', '"decisions":'),
  );
  renameSync(join(design, 'asks.json'), join(design, 'decisions.json'));
  change(design, 'replies/round-1.jsonl', (text) =>
    text.replaceAll('"ask":', '"decision":'),
  );
  change(design, 'takes/Front.dc.html', (text) =>
    text.replace('id="ask-1"', 'id="decision-1"'),
  );

  return design;
};
const change = (
  design: string,
  file: string,
  turn: (text: string) => string,
) => {
  const path = join(design, file);
  const text = readFileSync(path, 'utf8');
  const next = turn(text);
  if (next === text) throw new Error(`${ file } holds nothing to turn`);
  writeFileSync(path, next);
};

it('reads a design in the later words just as in today’s', async () => {
  const [ now, later ] = await Promise.all(
    [ false, true ].map(async (isLater) => {
      const { asks, comments, unsent } = await readDesign(designIn(isLater));

      return {
        asks: asks.map(({ pin: _pin, ...ask }) => ask),
        comments,
        unsent,
      };
    }),
  );
  expect(now?.asks.some(({ answer }) => answer !== undefined)).toBe(true);
  expect(later).toEqual(now);
});

it('writes its rounds into the file that is there, under the key it has', async () => {
  const design = designIn(true);
  change(design, 'decisions.json', (text) =>
    text
      .replace(/,\s*"pushed": 1/u, '')
      .replaceAll(/,\s*"round": 1(?=\s*\})/gu, ''),
  );
  change(design, 'decisions.json', (text) =>
    text.replace('"decisions"', '"round": 1, "decisions"'),
  );
  await claimPush(design);
  const file = JSON.parse(readFileSync(join(design, 'decisions.json'), 'utf8'));
  expect(readdirSync(design)).not.toContain('asks.json');
  expect(file).not.toHaveProperty('asks');
  expect(file).toMatchObject({
    decisions: [{ round: 1 }, { round: 1 }],
    pushed:    1,
  });
});

it('finds a decision by its number, whichever form is typed', async () => {
  const design = designIn(false);
  const { threads } = await readDesignLog(design);
  const id = threads[ 0 ]?.ask ?? '';
  const number = id.replace('ask-', '');
  const { marked, refused } = await markAsks(design, {
    as:   'seen',
    asks: [ `decision-${ number }@9`, `${ number }@9`, 'decision-900' ],
  });
  expect(marked).toEqual([]);
  expect(refused.map(({ why }) => why)).toEqual([
    'you were given no version 9 of it',
    'you were given no version 9 of it',
    'there is no such ask',
  ]);
});

it('announces nothing while two lists lie in a design, reads the newer one and names the other', async () => {
  const design = designIn(true);
  writeFileSync(
    join(design, 'asks.json'),
    '{ "asks": [], "round": 7, "screens": "takes" }',
  );
  expect((await readAsks(design)).round).toBe(1);
  expect((await readDesign(design)).leftFile).toBe('asks.json');
  await expect(claimPush(design)).rejects.toThrow(/two lists.*asks\.json/u);
});

it('refuses one number in both forms', async () => {
  const design = designIn(false);
  change(design, 'asks.json', (text) =>
    text.replace('"ask-2"', '"decision-1"').replace(/,\s*"pushed": 1/u, ''),
  );
  await expect(claimPush(design)).rejects.toThrow(
    /ask-1 and decision-1 are one number/u,
  );
});
