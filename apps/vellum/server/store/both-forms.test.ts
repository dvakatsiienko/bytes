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
import { describe, expect, it } from 'vitest';

import { decisionNameOf } from '../../wire/index.ts';
import { addressOfPin, findElements } from '../numbers/find-elements.ts';
import {
  claimPush,
  markDecisions,
  readDecisions,
  readDesign,
  readDesignLog,
  reopenDecision,
  sendToDesigner,
  writeAnswer,
} from './index.ts';
import { versionsOf } from './log.ts';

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

it('reads a design in the words of before just as in today’s', async () => {
  const [ now, later ] = await Promise.all(
    [ false, true ].map(async (isLater) => {
      const { comments, decisions, unsent } = await readDesign(
        designIn(isLater),
      );

      return {
        comments,
        decisions: decisions.map(({ pin: _pin, ...decision }) => decision),
        unsent,
      };
    }),
  );
  expect(now?.decisions.some(({ answer }) => answer !== undefined)).toBe(true);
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
  const id = threads[ 0 ]?.decision ?? '';
  const number = id.replace('ask-', '');
  const { marked, refused } = await markDecisions(design, {
    as:        'seen',
    decisions: [ `decision-${ number }@9`, `${ number }@9`, 'decision-900' ],
  });
  expect(marked).toEqual([]);
  expect(refused.map(({ why }) => why)).toEqual([
    'you were given no version 9 of it',
    'you were given no version 9 of it',
    'there is no such decision',
  ]);
});

it('announces nothing while two lists lie in a design, reads the newer one and names the other', async () => {
  const design = designIn(true);
  writeFileSync(
    join(design, 'asks.json'),
    '{ "asks": [], "round": 7, "screens": "takes" }',
  );
  expect((await readDecisions(design)).round).toBe(1);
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

describe('one number asked in the other form', () => {
  const ID = 'decision-60';
  /** `ask-60`, ticked by him; then the designer writes the same number anew */
  const design60 = async (
    next: { id?: string; question?: string; round?: number } = {},
  ) => {
    const design = designIn(false);
    const path = join(design, 'asks.json');
    const list = () => JSON.parse(readFileSync(path, 'utf8'));
    const old = {
      id:       'ask-60',
      kind:     'open',
      question: 'this one?',
      round:    1,
      screen:   'Front.dc.html',
    };
    const write = (one: { round: number }) =>
      writeFileSync(
        path,
        JSON.stringify({ ...list(), asks: [ one ], round: one.round }),
      );
    const screen = join(design, 'takes', old.screen);
    const pinAs = (id: string) => {
      const html = readFileSync(screen, 'utf8');
      writeFileSync(
        screen,
        html.replace(/id="(?:ask|decision)-\d+"/u, `id="${ id }"`),
      );
    };
    write(old);
    pinAs('ask-60');
    await writeAnswer(design, {
      id:       'ask-60',
      isReady:  true,
      key:      'first',
      note:     'a',
      pick:     null,
      question: old.question,
    });
    write({ ...old, ...next });

    return { design, pinAs, question: next.question ?? old.question };
  };

  it('two questions that go in one handover get two versions', async () => {
    const { design, question } = await design60({
      id:       ID,
      question: 'and that one?',
      round:    2,
    });
    await writeAnswer(design, {
      id:      ID,
      isReady: true,
      key:     'second',
      note:    'b',
      pick:    null,
      question,
    });
    await sendToDesigner(design, 'sent');
    const log = await readDesignLog(design);
    expect(
      versionsOf(log, ID)
        .map(({ version }) => version)
        .toSorted(),
    ).toEqual([ 1, 2 ]);
  });

  it('a press in the old form goes to it, and is written in today’s words', async () => {
    const { design, pinAs, question } = await design60({ id: ID });
    pinAs(ID);
    await writeAnswer(design, {
      id:      'ask-60',
      isReady: true,
      key:     'later',
      note:    'b',
      pick:    null,
      question,
    });
    const {
      decisions: [ decision ],
    } = await readDesign(design);
    expect(decision).toMatchObject({
      id:      ID,
      isMoved: false,
      state:   'answered',
    });
    expect(decision?.answer?.notes.map(({ text }) => text)).toEqual([ 'a', 'b' ]);
    const said = readFileSync(join(design, 'replies/round-1.jsonl'), 'utf8');
    expect(said).toContain('"decision":"decision-60"');
    expect(said).not.toContain('"ask":"decision-60"');
  });

  it('its spot is gone: an answer and a reopening in the old form are refused too', async () => {
    const { design, pinAs, question } = await design60({ id: ID });
    pinAs('ask-61');
    const press = { id: 'ask-60', key: 'late', question };
    await expect(
      writeAnswer(design, { ...press, note: 'b', pick: null }),
    ).rejects.toThrow(/spot is gone/u);
    await expect(reopenDecision(design, press)).rejects.toThrow(
      /spot is gone/u,
    );
  });
});

it('refuses a file with a list under each name, and touches nothing in it', async () => {
  const design = designIn(false);
  change(design, 'asks.json', (text) =>
    text.replace('"asks":', '"decisions": [], "asks":'),
  );
  const before = readFileSync(join(design, 'asks.json'), 'utf8');
  await expect(readDecisions(design)).rejects.toThrow(
    /under `asks` and under/u,
  );
  await expect(claimPush(design)).rejects.toThrow(/under `asks` and under/u);
  expect(readFileSync(join(design, 'asks.json'), 'utf8')).toBe(before);
});

it('of a pin in each form the ask’s own is lit, and a comment lands there', async () => {
  const design = designIn(false);
  change(design, 'takes/Front.dc.html', (text) =>
    text.replace(/(?=<[^<>]*id="ask-1")/u, '<p id="decision-1">other</p>'),
  );
  const { decisions } = await readDesign(design);
  expect(decisions.find(({ id }) => id === 'ask-1')?.pin).toBe('ask-1');

  const both = '<main><p id="decision-1">other</p><p id="ask-1">own</p></main>';
  expect(addressOfPin(both, 'ask-1')?.text).toBe('own');
  expect(addressOfPin(both, 'decision-1')?.text).toBe('other');
});

it('an agent finds a pin by its number in either form', () => {
  const html = '<main><p id="decision-3">here</p><p>of ask-3</p></main>';
  expect(
    findElements(html, 'ask-3').map(({ address }) => address.text),
  ).toEqual([ 'here' ]);
});

it('says «decision-3» of either form, with the version behind it, and leaves any other name', () => {
  expect(
    [ 'ask-3', 'decision-3', 'ask-3@2', 'ask-3b', 'task-3', 'ask-' ].map(
      decisionNameOf,
    ),
  ).toEqual([
    'decision-3',
    'decision-3',
    'decision-3@2',
    'ask-3b',
    'task-3',
    'ask-',
  ]);
});
