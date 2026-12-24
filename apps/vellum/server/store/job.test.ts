import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  claimPush,
  clearRounds,
  markAsks,
  readJob,
  reopenAsk,
  sendToDesigner,
  takeInOld,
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

let job: string;
const shortHash = /^[0-9a-f]{8}$/u;

beforeEach(() => {
  job = mkdtempSync(join(tmpdir(), 'loupe-job-'));
  mkdirSync(join(job, 'boards'));
  writeFileSync(
    join(job, 'boards/canvas.json'),
    JSON.stringify({
      boards: {
        'a.dc.html': { h: 100, title: 'board a', w: 200, x: 0, y: 0 },
        'b.dc.html': { h: 100, w: 200, x: 300, y: 0 },
      },
      title: 'test job',
    }),
  );
  writeFileSync(
    join(job, 'boards/a.dc.html'),
    '<header id="ask-1">pinned</header>',
  );
  writeFileSync(
    join(job, 'boards/b.dc.html'),
    '<header id="ask-2">pinned</header><footer>ask-3 is not pinned</footer>',
  );
  writeFileSync(
    join(job, 'asks.json'),
    JSON.stringify({
      asks: [
        {
          board:     'a.dc.html',
          id:        'ask-1',
          kind:      'pick',
          options:   [ 'x', 'y' ],
          question:  'x or y?',
          recommend: 0,
        },
        {
          board:    'b.dc.html',
          id:       'ask-2',
          kind:     'open',
          question: 'what now?',
        },
        {
          board:    'b.dc.html',
          id:       'ask-3',
          kind:     'confirm',
          options:  [ 'yes', 'no' ],
          question: 'and this?',
        },
      ],
      boards: 'boards',
      round:  1,
    }),
  );
});

const stateOf = async (id: string) =>
  (await readJob(job)).asks.find((ask) => ask.id === id)?.state;

describe('readJob', () => {
  it('reads an ask without an answer as open', async () => {
    expect(await stateOf('ask-1')).toBe('open');
  });

  it('marks an ask whose pin is gone from its board as moved', async () => {
    const { asks } = await readJob(job);
    expect(asks.map((ask) => ask.isMoved)).toEqual([ false, false, true ]);
  });

  it('reads on without a board that is gone: its ask alone is locked, and its answer is stuck', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    const asks = JSON.parse(readFileSync(join(job, 'asks.json'), 'utf8'));
    asks.asks[ 0 ].board = 'gone.dc.html';
    writeFileSync(join(job, 'asks.json'), JSON.stringify(asks));
    const view = await readJob(job);
    expect([
      view.asks.map((ask) => ask.isMoved),
      view.stuck,
      view.unsent,
    ]).toEqual([[ true, false, true ], [ 'ask-1' ], []]);
    // named, and its file is not there
    const canvas = join(job, 'boards/canvas.json');
    const { boards } = JSON.parse(readFileSync(canvas, 'utf8'));
    const [ box ] = Object.values(boards);
    writeFileSync(
      canvas,
      JSON.stringify({ boards: { ...boards, 'gone.dc.html': box } }),
    );
    expect((await readJob(job)).boards.map(({ file }) => file)).toEqual(
      Object.keys(boards),
    );
  });
});

describe('writeAnswer', () => {
  it('records the pick with the board revision', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 1 });
    const line = JSON.parse(
      readFileSync(join(job, 'replies/round-1.jsonl'), 'utf8'),
    );
    expect(line).toMatchObject({
      pick: 'y',
      rev:  expect.stringMatching(shortHash),
    });
  });

  it('refuses an option the ask does not have', async () => {
    await expect(
      writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 2 }),
    ).rejects.toThrow('has no option 3');
  });

  it('refuses a tick with nothing picked or written', async () => {
    await expect(
      writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: null }),
    ).rejects.toThrow('nothing to tick');
  });

  it('keeps every answer when answers arrive at once', async () => {
    await Promise.all([
      writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 }),
      writeAnswer(job, {
        id:      'ask-2',
        isReady: true,
        note:    'ship it',
        pick:    null,
      }),
    ]);
    const { asks } = await readJob(job);
    expect(asks.slice(0, 2).map((ask) => ask.state)).toEqual([
      'answered',
      'answered',
    ]);
  });
});

describe("an ask's life", () => {
  it('reads read once the designer marks the answer seen', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    await markAsks(job, { as: 'seen', asks: [ 'ask-1' ] });
    expect(await stateOf('ask-1')).toBe('read');
  });

  it('reads applied once the designer marks it applied', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    await markAsks(job, { as: 'applied', asks: [ 'ask-1' ], version: 'v2' });
    expect(await stateOf('ask-1')).toBe('applied');
  });

  it('reads open again after a reopen, even when it was applied', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    await markAsks(job, { as: 'applied', asks: [ 'ask-1' ], version: 'v2' });
    await reopenAsk(job, { id: 'ask-1' });
    expect(await stateOf('ask-1')).toBe('open');
  });

  it('reads answered for a new answer after an applied one', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    await markAsks(job, { as: 'applied', asks: [ 'ask-1' ], version: 'v2' });
    await reopenAsk(job, { id: 'ask-1' });
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 1 });
    expect(await stateOf('ask-1')).toBe('answered');
  });
});

describe('notes', () => {
  it('keep the pick', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 1 });
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'and make it bigger',
      pick:    null,
    });
    expect((await readJob(job)).asks[ 0 ]?.answer?.pick).toBe(1);
  });

  it('append, oldest first, each with its time', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'first',
      pick:    null,
    });
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'second',
      pick:    null,
    });
    const notes = (await readJob(job)).asks[ 0 ]?.answer?.notes ?? [];
    expect(notes.map((note) => note.text)).toEqual([ 'first', 'second' ]);
  });

  it('survive a reopen', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'keep this',
      pick:    0,
    });
    await reopenAsk(job, { id: 'ask-1' });
    const [ ask ] = (await readJob(job)).asks;
    expect([ ask?.state, ask?.answer?.notes.length ]).toEqual([ 'open', 1 ]);
  });

  it('put words he changed in the place of the old ones, one the designer has too', async () => {
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'told',
      pick:    0,
    });
    await sendToDesigner(job);

    for (const note of [ 'half', 'done' ])
      await writeAnswer(job, { id: 'ask-1', note, pick: null });

    const notes = (await readJob(job)).asks[ 0 ]?.answer?.notes ?? [];
    expect(notes.map(({ isSent }) => isSent)).toEqual([ true, false, false ]);
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'whole',
      over:    notes.map(({ id }) => id),
      pick:    null,
    });
    const after = (await readJob(job)).asks[ 0 ]?.answer?.notes ?? [];
    expect(after.map(({ text }) => text)).toEqual([ 'whole' ]);
  });

  it('stay his when the answer they were under is taken back and that is sent', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'or',
      pick:    null,
    });
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: false,
      note:    '',
      pick:    null,
    });
    await sendToDesigner(job);
    const [ ask ] = (await readJob(job)).asks;
    expect([ ask?.state, ask?.stand, ask?.answer?.notes ]).toMatchObject([
      'open',
      'with him',
      [{ isSent: false, text: 'or' }],
    ]);
  });

  it('read an answer written as one text line as its first note', async () => {
    writeFileSync(
      join(job, 'answers.json'),
      JSON.stringify({
        'ask-1': {
          at:   '2026-10-02T12:00:00.000Z',
          pick: 0,
          rev:  'abcdef12',
          text: 'old line',
        },
      }),
    );
    expect((await readJob(job)).asks[ 0 ]?.answer?.notes).toEqual([
      expect.objectContaining({
        at:   '2026-10-02T12:00:00.000Z',
        text: 'old line',
      }),
    ]);
  });
});

describe('handovers', () => {
  const sentBy = async () =>
    (await readJob(job)).sent.map((handover) => handover.by);

  it('wait while an ask is still open', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    expect(await sentBy()).toEqual([]);
  });

  it('come once, when two tabs tick the last open ask', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, { id: 'ask-2', note: 'go', pick: null });
    const tick = { id: 'ask-2', isReady: true, note: '', pick: null };
    await Promise.all([ writeAnswer(job, tick), writeAnswer(job, tick) ]);
    expect(await sentBy()).toEqual([ 'all answered' ]);
  });

  it('leave a change after the last one alone until it is ticked', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, {
      id:      'ask-2',
      isReady: true,
      note:    'go',
      pick:    null,
    });
    await writeAnswer(job, { id: 'ask-1', note: 'one more thing', pick: null });
    expect([ await sentBy(), await stateOf('ask-1') ]).toEqual([
      [ 'all answered' ],
      'open',
    ]);
  });

  it('wait while words he typed under another ask are not ticked', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, {
      id:          'ask-2',
      isReady:     true,
      isRoundKept: true,
      note:        'go',
      pick:        null,
    });
    expect(await sentBy()).toEqual([]);
    await writeAnswer(job, {
      id:      'ask-1',
      isReady: true,
      note:    'the rest',
      pick:    null,
    });
    expect(await sentBy()).toEqual([ 'all answered' ]);
  });

  it('come early on «send to designer»', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await sendToDesigner(job);
    expect(await sentBy()).toEqual([ 'send to designer' ]);
  });

  it('read a handover written as «send round» as «send to designer»', async () => {
    writeFileSync(
      join(job, 'answers.json'),
      JSON.stringify({
        answers: {},
        sent:    [{ at: '2026-10-02T12:00:00.000Z', by: 'send round', round: 1 }],
      }),
    );
    expect(await sentBy()).toEqual([ 'send to designer' ]);
  });

  it('take «send to designer» with nothing new as done, and refuse it over answers with no tick', async () => {
    await sendToDesigner(job);
    expect(await sentBy()).toEqual([]);
    await writeAnswer(job, { id: 'ask-1', note: '', pick: 0 });
    await expect(sendToDesigner(job)).rejects.toThrow('none is ticked');
    await sendToDesigner(job, 'hold', true);
    expect(await sentBy()).toEqual([]);
  });
});

describe('a moved ask', () => {
  it('takes no answer', async () => {
    await expect(
      writeAnswer(job, { id: 'ask-3', isReady: true, note: '', pick: 0 }),
    ).rejects.toThrow('locked');
  });

  it('holds no round back: every live ask answered hands over', async () => {
    await writeAnswer(job, { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await writeAnswer(job, {
      id:      'ask-2',
      isReady: true,
      note:    'go',
      pick:    null,
    });
    expect((await readJob(job)).sent.map((handover) => handover.by)).toEqual([
      'all answered',
    ]);
  });

  it('keeps an answer it had on file, out of the next send', async () => {
    writeFileSync(
      join(job, 'answers.json'),
      JSON.stringify({
        answers: {
          'ask-3': {
            at:    '2026-10-02T12:00:00.000Z',
            notes: [],
            pick:  0,
            rev:   'abcdef12',
          },
        },
        sent: [],
      }),
    );
    const view = await readJob(job);
    expect([ view.asks[ 2 ]?.answer?.pick, view.unsent ]).toEqual([ 0, []]);
  });

  it('cannot be reopened', async () => {
    await expect(reopenAsk(job, { id: 'ask-3' })).rejects.toThrow('locked');
  });
});

describe('claimPush', () => {
  it('keeps what the designer saves in the asks while the boards get their numbers', async () => {
    const path = join(job, 'asks.json');
    const claim = claimPush(job);
    await new Promise((resolve) => {
      setTimeout(resolve, 40);
    });
    const asks = JSON.parse(readFileSync(path, 'utf8')) as { boards: string };
    writeFileSync(path, JSON.stringify({ ...asks, asks: [] }));
    await claim;

    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({
      asks:   [],
      pushed: 1,
    });
  });

  it.each([
    [ 'a round', () => claimPush(job), { pushed: 1 }],
    [ 'a clear', () => clearRounds(job, async () => {}), {}],
    [
      'an import',
      () => {
        writeFileSync(
          join(job, 'answers.json'),
          JSON.stringify({ answers: {}, sent: [] }),
        );

        return takeInOld(job);
      },
      {},
    ],
  ])(
    'keeps a save that comes right before the write of %s, and all fields of his own',
    async (_name, act, own) => {
      const path = join(job, 'asks.json');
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
    await claimPush(job);
    await expect(claimPush(job)).rejects.toThrow('round 1 was pushed already');
  });
});
