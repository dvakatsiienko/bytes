import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  claimPush,
  clearRounds,
  markDecisions,
  readDesign,
  reopenDecision,
  sendToDesigner,
  writeAnswer,
} from './index.ts';

/** what somebody else does between the look at a file and the swap */
let meanwhile: (() => void) | undefined;
vi.mock(import('../write-whole.ts'), async (importOriginal) => {
  const real = await importOriginal();

  return {
    ...real,
    swapIf: (path, text, isStill, beforeLook, beside) =>
      real.swapIf(
        path,
        text,
        isStill,
        async () => {
          await beforeLook();
          meanwhile?.();
          meanwhile = undefined;
        },
        beside,
      ),
  };
});

let design: string;
const shortHash = /^[0-9a-f]{8}$/u;

beforeEach(() => {
  design = mkdtempSync(join(tmpdir(), 'lens-design-'));
  mkdirSync(join(design, 'screens'));
  writeFileSync(
    join(design, 'screens/canvas.json'),
    JSON.stringify({
      boards: {
        'a.dc.html': { h: 100, title: 'screen a', w: 200, x: 0, y: 0 },
        'b.dc.html': { h: 100, w: 200, x: 300, y: 0 },
      },
      title: 'test design',
    }),
  );
  writeFileSync(
    join(design, 'screens/a.dc.html'),
    '<header id="ask-1">pinned</header>',
  );
  writeFileSync(
    join(design, 'screens/b.dc.html'),
    '<header id="ask-2">pinned</header><footer>ask-3 is not pinned</footer>',
  );
  writeFileSync(
    join(design, 'decisions.json'),
    JSON.stringify({
      decisions: [
        {
          screen:    'a.dc.html',
          id:        'ask-1',
          kind:      'pick',
          options:   [ 'x', 'y' ],
          question:  'x or y?',
          recommend: 0,
        },
        {
          screen:   'b.dc.html',
          id:       'ask-2',
          kind:     'open',
          question: 'what now?',
        },
        {
          screen:   'b.dc.html',
          id:       'ask-3',
          kind:     'confirm',
          options:  [ 'yes', 'no' ],
          question: 'and this?',
        },
      ],
      screens: 'screens',
      round:   1,
    }),
  );
});

const stateOf = async (id: string) =>
  (await readDesign(design)).decisions.find((decision) => decision.id === id)
    ?.state;

describe('readDesign', () => {
  it('reads a decision without an answer as open', async () => {
    expect(await stateOf('ask-1')).toBe('open');
  });

  it('marks a decision whose pin is gone from its screen as moved', async () => {
    const { decisions } = await readDesign(design);
    expect(decisions.map((decision) => decision.isMoved)).toEqual([
      false,
      false,
      true,
    ]);
  });

  it('reads on without a screen that is gone: its decision alone is locked, and its answer is stuck', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    const decisions = JSON.parse(
      readFileSync(join(design, 'decisions.json'), 'utf8'),
    );
    decisions.decisions[ 0 ].screen = 'gone.dc.html';
    writeFileSync(join(design, 'decisions.json'), JSON.stringify(decisions));
    const view = await readDesign(design);
    expect([
      view.decisions.map((decision) => decision.isMoved),
      view.stuck,
      view.unsent,
    ]).toEqual([[ true, false, true ], [ 'ask-1' ], []]);
    // named, and its file is not there
    const canvas = join(design, 'screens/canvas.json');
    const { boards: screens } = JSON.parse(readFileSync(canvas, 'utf8'));
    const [ box ] = Object.values(screens);
    writeFileSync(
      canvas,
      JSON.stringify({ boards: { ...screens, 'gone.dc.html': box } }),
    );
    expect((await readDesign(design)).screens.map(({ file }) => file)).toEqual(
      Object.keys(screens),
    );
  });
});

describe('writeAnswer', () => {
  it('records the pick with the screen revision', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    1,
    });
    const line = JSON.parse(
      readFileSync(join(design, 'replies/round-1.jsonl'), 'utf8'),
    );
    expect(line).toMatchObject({
      pick: 'y',
      rev:  expect.stringMatching(shortHash),
    });
  });

  it('refuses an option the decision does not have', async () => {
    await expect(
      writeAnswer(design, { id: 'ask-1', isReady: true, note: '', pick: 2 }),
    ).rejects.toThrow('has no option 3');
  });

  it('refuses a tick with nothing picked or written', async () => {
    await expect(
      writeAnswer(design, { id: 'ask-1', isReady: true, note: '', pick: null }),
    ).rejects.toThrow('nothing to tick');
  });

  it('keeps every answer when answers arrive at once', async () => {
    await Promise.all([
      writeAnswer(design, { id: 'ask-1', isReady: true, note: '', pick: 0 }),
      writeAnswer(design, {
        id:      'ask-2',
        isReady: true,
        note:    'ship it',
        pick:    null,
      }),
    ]);
    const { decisions } = await readDesign(design);
    expect(decisions.slice(0, 2).map((decision) => decision.state)).toEqual([
      'answered',
      'answered',
    ]);
  });
});

describe("a decision's life", () => {
  it('reads read once the designer marks the answer seen', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await markDecisions(design, { as: 'seen', decisions: [ 'ask-1' ] });
    expect(await stateOf('ask-1')).toBe('read');
  });

  it('reads applied once the designer marks it applied', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await markDecisions(design, {
      as:        'applied',
      decisions: [ 'ask-1' ],
      version:   'v2',
    });
    expect(await stateOf('ask-1')).toBe('applied');
  });

  it('reads open again after a reopen, even when it was applied', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await markDecisions(design, {
      as:        'applied',
      decisions: [ 'ask-1' ],
      version:   'v2',
    });
    await reopenDecision(design, { id: 'ask-1' });
    expect(await stateOf('ask-1')).toBe('open');
  });

  it('reads answered for a new answer after an applied one', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await markDecisions(design, {
      as:        'applied',
      decisions: [ 'ask-1' ],
      version:   'v2',
    });
    await reopenDecision(design, { id: 'ask-1' });
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    1,
    });
    expect(await stateOf('ask-1')).toBe('answered');
  });
});

describe('notes', () => {
  it('keep the pick', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    1,
    });
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'and make it bigger',
      pick:    null,
    });
    expect((await readDesign(design)).decisions[ 0 ]?.answer?.pick).toBe(1);
  });

  it('append, oldest first, each with its time', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'first',
      pick:    null,
    });
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'second',
      pick:    null,
    });
    const notes = (await readDesign(design)).decisions[ 0 ]?.answer?.notes ?? [];
    expect(notes.map((note) => note.text)).toEqual([ 'first', 'second' ]);
  });

  it('survive a reopen', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'keep this',
      pick:    0,
    });
    await reopenDecision(design, { id: 'ask-1' });
    const [ decision ] = (await readDesign(design)).decisions;
    expect([ decision?.state, decision?.answer?.notes.length ]).toEqual([
      'open',
      1,
    ]);
  });

  it('put words he changed in the place of the old ones, one the designer has too', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'told',
      pick:    0,
    });
    await sendToDesigner(design);

    for (const note of [ 'half', 'done' ])
      await writeAnswer(design, { id: 'ask-1', note, pick: null });

    const notes = (await readDesign(design)).decisions[ 0 ]?.answer?.notes ?? [];
    expect(notes.map(({ isSent }) => isSent)).toEqual([ true, false, false ]);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'whole',
      over:    notes.map(({ id }) => id),
      pick:    null,
    });
    const after = (await readDesign(design)).decisions[ 0 ]?.answer?.notes ?? [];
    expect(after.map(({ text }) => text)).toEqual([ 'whole' ]);
  });

  it('stay his when the answer they were under loses its tick, and the designer keeps the one before', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'or',
      pick:    null,
    });
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: false,
      note:    '',
      pick:    null,
    });
    await sendToDesigner(design);
    const [ decision ] = (await readDesign(design)).decisions;
    expect([
      decision?.state,
      decision?.stand,
      decision?.answer?.notes,
    ]).toMatchObject([ 'open', 'changed', [{ isSent: false, text: 'or' }]]);
  });
});

describe('handovers', () => {
  const sentBy = async () =>
    (await readDesign(design)).sent.map((handover) => handover.by);

  it('are made by no tick, not even the last one', async () => {
    for (const id of [ 'ask-1', 'ask-2' ])
      await writeAnswer(design, { id, isReady: true, note: 'go', pick: null });

    expect(await sentBy()).toEqual([]);
  });

  it('come once, when two tabs tick and wake at once', async () => {
    await writeAnswer(design, { id: 'ask-2', note: 'go', pick: null });
    const tick = {
      id:      'ask-2',
      isReady: true,
      note:    '',
      pick:    null,
      sendNow: true,
    };
    await Promise.all([ writeAnswer(design, tick), writeAnswer(design, tick) ]);
    expect(await sentBy()).toEqual([ 'send to designer' ]);
  });

  it('come early on «send to designer»', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    expect(await sentBy()).toEqual([ 'send to designer' ]);
  });

  it('are none when nothing new is ticked', async () => {
    await writeAnswer(design, { id: 'ask-1', note: '', pick: 0 });
    await sendToDesigner(design);
    expect(await sentBy()).toEqual([]);
  });
});

describe('a moved decision', () => {
  it('takes no answer', async () => {
    await expect(
      writeAnswer(design, { id: 'ask-3', isReady: true, note: '', pick: 0 }),
    ).rejects.toThrow('locked');
  });

  it('keeps an answer it had on file, out of the next send', async () => {
    const path = join(design, 'screens/b.dc.html');
    const screen = readFileSync(path, 'utf8');
    writeFileSync(path, `${ screen }<p id="ask-3">pinned</p>`);
    await writeAnswer(design, { id: 'ask-3', note: '', pick: 0 });
    writeFileSync(path, screen);
    const view = await readDesign(design);
    expect([ view.decisions[ 2 ]?.answer?.pick, view.unsent ]).toEqual([ 0, []]);
  });

  it('cannot be reopened', async () => {
    await expect(reopenDecision(design, { id: 'ask-3' })).rejects.toThrow(
      'locked',
    );
  });
});

describe('a broken decisions.json', () => {
  it.each([
    [
      'cut in a word',
      '{\n"round": 1,\n"decisions": [\n{"id": "ask-1"},\n{"id": "as',
      'decisions.json: line 5 is no json',
    ],
    [
      'cut after a decision',
      '{\n"round": 1,\n"decisions": [\n{"id": "ask-1"},\n',
      'decisions.json: line 4 is no json',
    ],
    [
      'with the marks of a merge',
      '{\n"round": 1,\n<<<<<<< HEAD\n"decisions": []\n}',
      'decisions.json: line 3: a merge left its marks here',
    ],
    [
      'with a slip that has no place',
      '{\n"round": x\n}',
      'decisions.json is no json',
    ],
    [ 'that is empty', '', 'decisions.json is no json' ],
    [
      'that holds words like a place',
      '{\n"round": x (line 9 column 1)',
      'decisions.json is no json',
    ],
  ])('is named by its line, %s', async (_what, text, why) => {
    writeFileSync(join(design, 'decisions.json'), text);
    await expect(readDesign(design)).rejects.toThrow(
      expect.objectContaining({ message: why }),
    );
  });
});

describe('claimPush', () => {
  it('keeps what the designer saves in the decisions while the screens get their numbers', async () => {
    const path = join(design, 'decisions.json');
    const claim = claimPush(design);
    await new Promise((resolve) => {
      setTimeout(resolve, 40);
    });
    const decisions = JSON.parse(readFileSync(path, 'utf8')) as {
      screens: string;
    };
    writeFileSync(path, JSON.stringify({ ...decisions, decisions: [] }));
    await claim;

    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({
      decisions: [],
      pushed:    1,
    });
  });

  it.each([
    [ 'a round', () => claimPush(design), { pushed: 1 }],
    [ 'a clear', () => clearRounds(design, async () => {}), {}],
  ])(
    'keeps a save that comes right before the write of %s, and all fields of his own',
    async (_name, act, own) => {
      const path = join(design, 'decisions.json');
      const file = JSON.parse(readFileSync(path, 'utf8'));
      const saved = {
        ...file,
        decisions: [
          { ...file.decisions[ 0 ], mood: 'calm', question: 'x, y or z?' },
        ],
        notes: { mine: true },
      };
      meanwhile = () => writeFileSync(path, JSON.stringify(saved));
      await act();

      expect(meanwhile).toBeUndefined();
      expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({
        ...saved,
        ...own,
        decisions: [{ ...saved.decisions[ 0 ], round: 1 }],
      });
    },
  );

  it('refuses a second push for the same round', async () => {
    await claimPush(design);
    await expect(claimPush(design)).rejects.toThrow(
      'round 1 was pushed already',
    );
  });
});
