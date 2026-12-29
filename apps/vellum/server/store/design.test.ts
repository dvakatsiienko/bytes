import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  claimPush,
  clearRounds,
  markAsks,
  readDesign,
  reopenAsk,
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
    join(design, 'asks.json'),
    JSON.stringify({
      asks: [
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
  (await readDesign(design)).asks.find((ask) => ask.id === id)?.state;

describe('readDesign', () => {
  it('reads an ask without an answer as open', async () => {
    expect(await stateOf('ask-1')).toBe('open');
  });

  it('marks an ask whose pin is gone from its screen as moved', async () => {
    const { asks } = await readDesign(design);
    expect(asks.map((ask) => ask.isMoved)).toEqual([ false, false, true ]);
  });

  it('reads on without a screen that is gone: its ask alone is locked, and its answer is stuck', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    const asks = JSON.parse(readFileSync(join(design, 'asks.json'), 'utf8'));
    asks.asks[ 0 ].screen = 'gone.dc.html';
    writeFileSync(join(design, 'asks.json'), JSON.stringify(asks));
    const view = await readDesign(design);
    expect([
      view.asks.map((ask) => ask.isMoved),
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

  it('refuses an option the ask does not have', async () => {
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
    const { asks } = await readDesign(design);
    expect(asks.slice(0, 2).map((ask) => ask.state)).toEqual([
      'answered',
      'answered',
    ]);
  });
});

describe("an ask's life", () => {
  it('reads read once the designer marks the answer seen', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await sendToDesigner(design);
    await markAsks(design, { as: 'seen', asks: [ 'ask-1' ] });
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
    await markAsks(design, { as: 'applied', asks: [ 'ask-1' ], version: 'v2' });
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
    await markAsks(design, { as: 'applied', asks: [ 'ask-1' ], version: 'v2' });
    await reopenAsk(design, { id: 'ask-1' });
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
    await markAsks(design, { as: 'applied', asks: [ 'ask-1' ], version: 'v2' });
    await reopenAsk(design, { id: 'ask-1' });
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
    expect((await readDesign(design)).asks[ 0 ]?.answer?.pick).toBe(1);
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
    const notes = (await readDesign(design)).asks[ 0 ]?.answer?.notes ?? [];
    expect(notes.map((note) => note.text)).toEqual([ 'first', 'second' ]);
  });

  it('survive a reopen', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'keep this',
      pick:    0,
    });
    await reopenAsk(design, { id: 'ask-1' });
    const [ ask ] = (await readDesign(design)).asks;
    expect([ ask?.state, ask?.answer?.notes.length ]).toEqual([ 'open', 1 ]);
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

    const notes = (await readDesign(design)).asks[ 0 ]?.answer?.notes ?? [];
    expect(notes.map(({ isSent }) => isSent)).toEqual([ true, false, false ]);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'whole',
      over:    notes.map(({ id }) => id),
      pick:    null,
    });
    const after = (await readDesign(design)).asks[ 0 ]?.answer?.notes ?? [];
    expect(after.map(({ text }) => text)).toEqual([ 'whole' ]);
  });

  it('stay his when the answer they were under is taken back and that is sent', async () => {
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
    const [ ask ] = (await readDesign(design)).asks;
    expect([ ask?.state, ask?.stand, ask?.answer?.notes ]).toMatchObject([
      'open',
      'with him',
      [{ isSent: false, text: 'or' }],
    ]);
  });
});

describe('handovers', () => {
  const sentBy = async () =>
    (await readDesign(design)).sent.map((handover) => handover.by);

  it('wait while an ask is still open', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    expect(await sentBy()).toEqual([]);
  });

  it('come once, when two tabs tick the last open ask', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, { id: 'ask-2', note: 'go', pick: null });
    const tick = { id: 'ask-2', isReady: true, note: '', pick: null };
    await Promise.all([ writeAnswer(design, tick), writeAnswer(design, tick) ]);
    expect(await sentBy()).toEqual([ 'all answered' ]);
  });

  it('leave a change after the last one alone until it is ticked', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      note:    'go',
      pick:    null,
    });
    await writeAnswer(design, {
      id:   'ask-1',
      note: 'one more thing',
      pick: null,
    });
    expect([ await sentBy(), await stateOf('ask-1') ]).toEqual([
      [ 'all answered' ],
      'open',
    ]);
  });

  it('wait while words he typed under another ask are not ticked', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, {
      id:          'ask-2',
      isReady:     true,
      isRoundKept: true,
      note:        'go',
      pick:        null,
    });
    expect(await sentBy()).toEqual([]);
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    'the rest',
      pick:    null,
    });
    expect(await sentBy()).toEqual([ 'all answered' ]);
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

  it('take «send to designer» with nothing new as done, and refuse it over answers with no tick', async () => {
    await sendToDesigner(design);
    expect(await sentBy()).toEqual([]);
    await writeAnswer(design, { id: 'ask-1', note: '', pick: 0 });
    await expect(sendToDesigner(design)).rejects.toThrow('none is ticked');
    await sendToDesigner(design, 'hold', true);
    expect(await sentBy()).toEqual([]);
  });
});

describe('a moved ask', () => {
  it('takes no answer', async () => {
    await expect(
      writeAnswer(design, { id: 'ask-3', isReady: true, note: '', pick: 0 }),
    ).rejects.toThrow('locked');
  });

  it('holds no round back: every live ask answered hands over', async () => {
    await writeAnswer(design, {
      id:      'ask-1',
      isReady: true,
      note:    '',
      pick:    0,
    });
    await writeAnswer(design, {
      id:      'ask-2',
      isReady: true,
      note:    'go',
      pick:    null,
    });
    expect(
      (await readDesign(design)).sent.map((handover) => handover.by),
    ).toEqual([ 'all answered' ]);
  });

  it('keeps an answer it had on file, out of the next send', async () => {
    const path = join(design, 'screens/b.dc.html');
    const screen = readFileSync(path, 'utf8');
    writeFileSync(path, `${ screen }<p id="ask-3">pinned</p>`);
    await writeAnswer(design, { id: 'ask-3', note: '', pick: 0 });
    writeFileSync(path, screen);
    const view = await readDesign(design);
    expect([ view.asks[ 2 ]?.answer?.pick, view.unsent ]).toEqual([ 0, []]);
  });

  it('cannot be reopened', async () => {
    await expect(reopenAsk(design, { id: 'ask-3' })).rejects.toThrow('locked');
  });
});

describe('a broken asks.json', () => {
  it.each([
    [
      'cut in a word',
      '{\n"round": 1,\n"asks": [\n{"id": "ask-1"},\n{"id": "as',
      'asks.json: line 5 is no json',
    ],
    [
      'cut after an ask',
      '{\n"round": 1,\n"asks": [\n{"id": "ask-1"},\n',
      'asks.json: line 4 is no json',
    ],
    [
      'with the marks of a merge',
      '{\n"round": 1,\n<<<<<<< HEAD\n"asks": []\n}',
      'asks.json: line 3: a merge left its marks here',
    ],
    [
      'with a slip that has no place',
      '{\n"round": x\n}',
      'asks.json is no json',
    ],
    [ 'that is empty', '', 'asks.json is no json' ],
    [
      'that holds words like a place',
      '{\n"round": x (line 9 column 1)',
      'asks.json is no json',
    ],
  ])('is named by its line, %s', async (_what, text, why) => {
    writeFileSync(join(design, 'asks.json'), text);
    await expect(readDesign(design)).rejects.toThrow(
      expect.objectContaining({ message: why }),
    );
  });
});

describe('claimPush', () => {
  it('keeps what the designer saves in the asks while the screens get their numbers', async () => {
    const path = join(design, 'asks.json');
    const claim = claimPush(design);
    await new Promise((resolve) => {
      setTimeout(resolve, 40);
    });
    const asks = JSON.parse(readFileSync(path, 'utf8')) as { screens: string };
    writeFileSync(path, JSON.stringify({ ...asks, asks: [] }));
    await claim;

    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({
      asks:   [],
      pushed: 1,
    });
  });

  it.each([
    [ 'a round', () => claimPush(design), { pushed: 1 }],
    [ 'a clear', () => clearRounds(design, async () => {}), {}],
  ])(
    'keeps a save that comes right before the write of %s, and all fields of his own',
    async (_name, act, own) => {
      const path = join(design, 'asks.json');
      const file = JSON.parse(readFileSync(path, 'utf8'));
      const saved = {
        ...file,
        asks:  [{ ...file.asks[ 0 ], mood: 'calm', question: 'x, y or z?' }],
        notes: { mine: true },
      };
      meanwhile = () => writeFileSync(path, JSON.stringify(saved));
      await act();

      expect(meanwhile).toBeUndefined();
      expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({
        ...saved,
        ...own,
        asks: [{ ...saved.asks[ 0 ], round: 1 }],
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
