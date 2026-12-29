import { mkdirSync, mkdtempSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import { designInForce } from '../../src/outbox/in-force.ts';
import type { Press } from '../../src/outbox/outbox.ts';
import { foldComments, viewOf, withWrite } from '../../wire/index.ts';
import type {
  CommentLine,
  CommentView,
  CommentWrite,
} from '../../wire/index.ts';
import {
  designCommentsToAgents,
  markDecisions,
  markDelivered,
  readDesign,
  readDesignLog,
  reopenDecision,
  sendToDesigner,
  writeAnswer,
  writeDesignComments,
} from './index.ts';

/**
 * Every state of an answer and of a comment, with the order that leads to it.
 * The server says it from the log; the page says it from what the server told
 * before his last steps, with those still waiting in the browser. Both must say
 * the last column.
 */
const DECISIONS = [
  [ '', 'with him' ],
  [ 'pick', 'with him' ],
  [ 'pick, tick', 'ready' ],
  [ 'pick, tick, untick', 'with him' ],
  [ 'pick, tick, note', 'changed' ],
  [ 'pick, tick, other', 'changed' ],
  [ 'pick, tick, other, tick', 'ready' ],
  [ 'pick, tick, other, untick', 'changed' ],
  [ 'pick, tick, other, none', 'with him' ],
  [ 'pick, tick, other, send', 'changed' ],
  [ 'pick, tick, other, send, pick', 'sent' ],
  [ 'pick, tick, other, send, print, pick', 'read' ],
  [ 'pick, tick, send, other, tick, pick', 'changed' ],
  [ 'pick, tick, send', 'sent' ],
  [ 'pick, tick now', 'sent' ],
  [ 'pick, tick now, untick', 'taken back' ],
  [ 'the rest is answered, pick, tick', 'ready' ],
  [ 'the rest is answered, pick, tick, untick', 'with him' ],
  [ 'pick, tick, send, print', 'read' ],
  [ 'pick, tick, send, print, apply', 'applied' ],
  [ 'pick, tick, send, untick', 'taken back' ],
  [ 'pick, tick, send, untick, tick', 'sent' ],
  [ 'pick, tick, send, print, untick, tick', 'read' ],
  [ 'pick, tick, send, print, apply, untick, tick', 'applied' ],
  [ 'pick, tick, send, other', 'changed' ],
  [ 'pick, tick, send, other, tick', 'ready' ],
  [ 'pick, tick, send, other, pick, tick', 'sent' ],
  [ 'pick, tick, send, other, pick', 'sent' ],
  [ 'pick, tick, send, print, other, pick', 'read' ],
  [ 'pick, tick, send, print, apply, other, pick', 'applied' ],
  [ 'pick, tick, send, print, other, pick, apply', 'applied' ],
  [ 'pick, tick, send, other, pick, other', 'changed' ],
  [ 'pick, tick, send, print, other, send, pick', 'read' ],
  [ 'pick, tick, send, untick, other, pick', 'sent' ],
  [ 'pick, tick, send, untick, pick', 'sent' ],
  [ 'pick, tick, send, other, untick', 'changed' ],
  [ 'pick, tick, send, reopen, pick', 'sent' ],
  [ 'pick, tick, send, note, other, pick', 'changed' ],
  [ 'pick, tick, other, pick', 'ready' ],
  [ 'note, tick, send, other, none', 'sent' ],
  [ 'note, tick, send, edit, other, none', 'ready' ],
  [ 'note, tick, send, other, you decide', 'sent' ],
  [ 'note, tick, send, untick, you decide', 'sent' ],
  [ 'note, tick, send, other, you decide, untick', 'taken back' ],
  [ 'note, tick, send, edit, other, you decide', 'ready' ],
  [ 'you decide, tick, send, other, you decide', 'sent' ],
  [ 'you decide, tick, send, note, you decide', 'changed' ],
  [ 'pick, tick, send, note', 'changed' ],
  [ 'pick, tick, send, note, tick', 'ready' ],
  [ 'pick, tick, send, reopen', 'taken back' ],
  [ 'pick, tick, send, print, reopen, other', 'taken back' ],
  [ 'pick, tick, send, print, reopen, note', 'taken back' ],
  [ 'pick, tick, send, print, reopen, other, pick', 'read' ],
  [ 'pick, tick, send, print, reopen, other, tick', 'ready' ],
  [ 'pick, tick, send, print, reopen, other, send', 'with him' ],
  [ 'pick, tick, send, print, reopen, tick', 'read' ],
  [ 'pick, tick, send, print, reopen, send, tick', 'ready' ],
  [ 'pick, tick, send, none', 'taken back' ],
  [ 'pick, tick, send, untick, send', 'with him' ],
  [ 'pick, tick, send, untick, send, tick', 'ready' ],
  [ 'note, tick, send, edit', 'ready' ],
  [ 'pick, note, tick, delete', 'ready' ],
  [ 'pick, note, tick, send, delete', 'sent' ],
  [ 'pick, note, tick, send, delete, print', 'read' ],
  [ 'pick, note, tick, send, print, delete', 'ready' ],
  [ 'pick, note, tick, send, print, delete, send', 'sent' ],
  [ 'pick, tick, send, print, note, tick, untick, delete', 'changed' ],
  [ 'pick, tick, send, print, note, tick, other, delete', 'changed' ],
  [ 'pick, tick, send, print, reopen, note, tick, other, delete', 'changed' ],
  [ 'pick, note, tick, none, other, delete', 'changed' ],
  [ 'pick, note, tick, none, other, delete, send, pick', 'sent' ],
  [ 'note, tick, other, delete', 'with him' ],
  [ 'note, tick, delete, pick, undo', 'with him' ],
  [ 'note, tick, delete, undo', 'ready' ],
  [ 'note, tick, send, delete', 'with him' ],
  [ 'note, tick, send, delete, print, undo', 'ready' ],
  [ 'pick, note, tick, delete, send, print, undo', 'ready' ],
  [ 'note, tick, send, other, delete', 'with him' ],
  [ 'note, tick, send, untick, delete', 'with him' ],
  [ 'note, tick, send, other, tick, pick, delete', 'changed' ],
  [ 'note, tick, send, print, other, delete', 'changed' ],
  [ 'pick, note, tick, delete, other, undo, send, delete, pick', 'sent' ],
  [ 'note, tick, send, edit, back', 'sent' ],
  [ 'note, tick, send, edit, send', 'sent' ],
  [ 'note, tick, edit, edit more', 'ready' ],
  [ 'pick, tick, send, note, tick, untick, send', 'changed' ],
  [ 'pick, tick, send, print, reopen, other, tick, untick', 'taken back' ],
  [ 'pick, tick, the rest loses its pin, tick', 'ready' ],
  [ 'pick, tick, no pin', 'locked' ],
  [ 'pick, tick, no file', 'locked' ],
  [ 'pick, tick, send, print, apply, no pin', 'applied' ],
  [ 'pick, tick, send, print, apply, no file', 'applied' ],
  [ 'pick, tick, send, print, apply, no pin, reopen', 'taken back' ],
  [ 'pick, tick, send, print, apply, no file, reopen', 'locked' ],
] as const;

/** where it stands, and how many comments wait for a send */
const COMMENTS = [
  [ 'designer asks', 'with him, 0' ],
  [ 'designer asks, he ticks', 'ready, 1' ],
  [ 'designer asks, he replays', 'ready, 1' ],
  [ 'designer asks, he says', 'with him, 0' ],
  [ 'designer asks, he ticks, he takes off', 'with him, 0' ],
  [ 'designer asks, he ticks with words, he takes off', 'with him, 0' ],
  [ 'designer asks, he ticks, send', 'sent, 0' ],
  [ 'designer asks, he ticks, send, designer reads', 'read, 0' ],
  [ 'designer asks, he ticks, send, he takes off', 'taken back, 1' ],
  [ 'designer asks, he ticks, send, he takes off, he ticks', 'sent, 0' ],
  [ 'designer asks, he ticks, send, he says', 'taken back, 1' ],
  [ 'designer asks, he ticks, send, he says, he ticks', 'ready, 1' ],
  [ 'designer asks, he ticks, clio reads', 'ready, 1' ],
  [ 'designer asks, he ticks, clio reads, he takes off', 'with him, 0' ],
  [ 'designer asks, he ticks, send, clio reads, he takes off', 'taken back, 1' ],
  [ 'designer asks, he ticks, send, designer asks anew', 'with him, 0' ],
  [ 'designer asks, he resolves', 'ready, 1' ],
  [ 'designer asks, he ticks, send, he resolves', 'ready, 1' ],
  [ 'designer asks, he ticks, send, designer resolves', 'settled, 0' ],
  [ 'designer asks, he ticks, send, designer resolves, he says', 'ready, 1' ],
  [ 'designer asks, he resolves, he reopens', 'ready, 1' ],
  [ 'clio asks, he ticks', 'waits, 0' ],
  [ 'clio asks, he ticks, send', 'waits, 0' ],
  [ 'clio asks, he ticks, clio reads', 'read, 0' ],
  [ 'clio asks, he ticks, crow reads', 'waits, 0' ],
  [ 'clio asks, he ticks, crow reads, he takes off', 'with him, 0' ],
  [ 'clio asks, he ticks, clio reads, he takes off', 'taken back, 0' ],
  [ 'clio asks, he ticks, clio reads, he takes off, clio reads', 'with him, 0' ],
  [
    'clio asks, he ticks, clio reads, he takes off, designer reads',
    'taken back, 0',
  ],
  [
    'designer asks, clio asks anew, he ticks, designer reads, he takes off',
    'taken back, 1',
  ],
  [
    'designer asks, he ticks, send, he ticks with words, he takes off, he ticks',
    'ready, 1',
  ],
  [
    'designer asks, he ticks, send, he ticks with words, he ticks, he ticks',
    'ready, 1',
  ],
  [
    'designer asks, he ticks, send, he ticks with words, clio reads, he takes off, he ticks',
    'ready, 1',
  ],
  [ 'he opens, he says', 'ready, 1' ],
  [ 'he opens, send', 'sent, 0' ],
  [ 'he opens, clio reads', 'ready, 1' ],
  [ 'he opens, send, clio reads', 'read, 0' ],
  [ 'he opens, send, he says', 'ready, 1' ],
  [ 'he opens, send, designer reads, he takes back', 'gone, 1' ],
  [ 'he opens, clio reads, he takes back', 'gone, 1' ],
  [ 'he opens, send, he takes back', 'gone, 0' ],
  [ 'clio says, he says', 'waits, 0' ],
  [ 'clio says, he resolves', 'ready, 1' ],
  [ 'designer says, he says', 'ready, 1' ],
  [ 'designer says, clio says too, he says', 'ready, 1' ],
  [ 'designer says, he says, clio says too, he says', 'ready, 1' ],
] as const;

/** on a drawing nobody sends: any agent's look tells of his tick */
const ON_A_DRAWING = [
  [ 'designer asks, he ticks', 'waits' ],
  [ 'designer asks, he ticks, he takes off', 'with him' ],
  [ 'designer asks, he ticks, clio reads', 'read' ],
  [ 'designer asks, he ticks, clio reads, he takes off', 'taken back' ],
  [ 'designer asks, he ticks, clio reads, he takes off, clio reads', 'with him' ],
  // one heard of the tick, another looks: the first has still to hear
  [
    'designer asks, he ticks, designer reads, he takes off, clio reads',
    'taken back',
  ],
  [
    'designer asks, he ticks, designer reads, he takes off, clio reads, designer reads',
    'with him',
  ],
] as const;

const decisionSays = ({ decisions: [ decision ], unsent }: Design) => {
  if (decision?.isMoved) return 'locked';
  const goes = decision !== undefined && unsent.includes(decision.id);
  // the count and the state are told apart in the view, and have to agree
  expect(goes).toBe(
    decision?.stand === 'ready' ||
      decision?.stand === 'taken back' ||
      (decision?.stand === 'changed' && decision.told?.as === 'ready'),
  );

  return decision?.stand;
};
const commentSays = ({ comments: [ comment ], unsentComments }: Design) =>
  `${ comment?.stand ?? 'gone' }, ${ unsentComments }`;

it.each([
  ...DECISIONS.map((row) => [ ...row, decisionSays ] as const),
  ...COMMENTS.map((row) => [ ...row, commentSays ] as const),
])('%s: %s', async (said, should, says) => {
  const steps = said === '' ? [] : said.split(', ');
  const all = newDesign();

  for (const step of steps) await play(all, step);
  expect(says(await readDesign(all.dir))).toBe(should);

  // his last steps wait in the browser, a send of his among them or not
  for (const isWaiting of [
    isHis,
    (step: string) => step === 'send' || isHis(step),
  ])
    await sayOnPage(steps, isWaiting, should, says);
});

const sayOnPage = async (
  steps: readonly string[],
  isWaiting: (step: string) => boolean,
  should: string,
  says: (design: Design) => string | undefined,
) => {
  const early = newDesign();
  const mine = steps.findLastIndex((step) => !isWaiting(step)) + 1;

  for (const step of steps.slice(0, mine)) await play(early, step);
  const presses: Press[] = [];

  for (const step of steps.slice(mine)) await play(early, step, presses);
  const read = async () => ({
    ...(await readDesign(early.dir)),
    asked:       1,
    screenFiles: '',
    name:        'design',
  });
  const kept = await read();
  const waiting = designInForce(kept, { gone: [], presses });
  const gone = presses.map((press) => ({ at: 2, press }));
  expect(says(waiting)).toBe(should);

  // landed one by one, and the design not read back
  for (const [ index, press ] of presses.entries()) {
    await land(early.dir, press);
    const on = {
      gone:    gone.slice(0, index + 1),
      presses: presses.slice(index + 1),
    };
    expect(says(designInForce(kept, on))).toBe(should);
    // read back before the page saw it leave: said once, and what comes behind it stays as it is
    expect(says(designInForce(await read(), on))).toBe(should);
  }

  const both = await read();
  expect(notesOf(waiting)).toEqual(notesOf(both));
  const again = designInForce(both, { gone, presses: [] });
  expect(says(again)).toBe(should);
  expect(notesOf(again)).toEqual(notesOf(both));
};

it.each(ON_A_DRAWING)('on a drawing, %s: %s', (said, should) => {
  const spot = { at: [ 0, 0 ] as [number, number] };
  const at = '2026-12-24T00:00:00.000Z';
  const tick = { comment: 1, kind: 'reply', mark: 'tick', saw: 1, text: 'yes' };
  const lines: Record<string, object> = {
    'clio reads':     { author: 'clio', comments: [ 1 ], kind: 'read' },
    'designer reads': { author: 'designer', comments: [ 1 ], kind: 'read' },
    'designer asks':  {
      address,
      asks:    {},
      author:  'designer',
      comment: 1,
      kind:    'open',
      spot,
      text:    'Bigger?',
    },
    'he takes off': {
      ...tick,
      author: 'dima',
      mark:   'off',
      text:   'not yet, I take that back',
    },
    'he ticks': { ...tick, author: 'dima' },
  };
  const steps = said.split(', ').map((step, index) => ({
    ...lines[ step ],
    at,
    id: `${ index }`,
  })) as CommentLine[];
  const shown = (some: readonly CommentLine[]) => {
    const comment = foldComments(some).get(1);
    if (!comment) throw new Error('it is not there');

    return {
      ...viewOf(comment, 0),
      place:    { is: 'here' },
      saidThen: 'told by the server alone',
    } as CommentView;
  };
  expect(shown(steps).stand).toBe(should);

  // the page lays his last one over what the server told before it
  const last = steps.at(-1) as CommentLine & CommentWrite;
  if (!('author' in last && last.author === 'dima')) return;
  const { author: _author, ...write } = last;
  expect(
    withWrite(
      shown(steps.slice(0, -1)),
      write as Parameters<typeof withWrite>[ 1 ],
      at,
    ),
  ).toMatchObject({ saidThen: 'told by the server alone', stand: should });
});

const notesOf = ({ decisions: [ decision ] }: Design) =>
  decision?.answer?.notes.map(({ isSent, text }) => [ isSent, text ]);

it('leaves a question whose screen has no file out of the round and out of a send', async () => {
  const at = newDesign();
  await play(at, 'pick');
  await play(at, 'tick');
  await play(at, 'no file');
  await sendToDesigner(at.dir);
  expect((await readDesignLog(at.dir)).handovers).toEqual([]);
  await writeAnswer(at.dir, {
    id:      'ask-2',
    isReady: true,
    note:    '',
    pick:    0,
    sendNow: true,
  });
  expect((await readDesignLog(at.dir)).handovers).toMatchObject([
    { replies: [ expect.any(String) ] },
  ]);
  expect(await readDesign(at.dir)).toMatchObject({
    stuck:  [ 'ask-1' ],
    unsent: [],
  });
});

it('sends nothing by a pick that brings back what the designer has', async () => {
  const at = newDesign();

  for (const step of [ 'pick', 'tick', 'send', 'other' ]) await play(at, step);
  await writeAnswer(at.dir, { id: 'ask-2', isReady: true, note: '', pick: 0 });
  const view = {
    ...(await readDesign(at.dir)),
    asked:       1,
    screenFiles: '',
    name:        'design',
  };
  const presses: Press[] = [];
  await play(at, 'pick', presses);
  expect(designInForce(view, { gone: [], presses })).toMatchObject({
    isSending: false,
    unsent:    [ 'ask-2' ],
  });

  for (const press of presses) await land(at.dir, press);
  expect(await readDesign(at.dir)).toMatchObject({ unsent: [ 'ask-2' ] });
  expect((await readDesignLog(at.dir)).handovers).toHaveLength(1);
});

let ids = 0;
const newId = () => {
  ids += 1;

  return `s${ ids }`;
};

const newDesign = (): At => {
  const dir = mkdtempSync(join(tmpdir(), 'vellum-states-'));
  const box = { h: 1, w: 1, x: 0, y: 0 };
  mkdirSync(join(dir, 'screens'));
  writeFileSync(
    join(dir, 'screens/canvas.json'),
    JSON.stringify({ boards: { 'a.dc.html': box, 'b.dc.html': box } }),
  );
  writeFileSync(
    join(dir, 'screens/a.dc.html'),
    '<main><p id="ask-1">x</p><button data-vellum="n1">Play</button></main>',
  );
  writeFileSync(join(dir, 'screens/b.dc.html'), '<p id="ask-2">x</p>');
  const decision = (id: string, screen: string) => ({
    screen,
    id,
    kind:     'pick',
    options:  [ 'x', 'y' ],
    question: `${ id }?`,
  });
  writeFileSync(
    join(dir, 'decisions.json'),
    JSON.stringify({
      decisions: [
        decision('ask-1', 'a.dc.html'),
        decision('ask-2', 'b.dc.html'),
      ],
      screens: 'screens',
      round:   1,
    }),
  );

  return { dir, note: '', saw: 0 };
};

const land = async (dir: string, { body, call }: Press) => {
  if (call === 'answer') await writeAnswer(dir, body);
  if (call === 'reopen') await reopenDecision(dir, body);
  if (call === 'send') await sendToDesigner(dir, body.key);
  if (call === 'comments')
    await writeDesignComments(dir, 'dima', body.writes as CommentWrite[]);
};

const isHis = (step: string) =>
  /^(back|delete|edit|none|note|other|pick|reopen|tick|undo|untick|you decide|he (?!opens))/u.test(
    step,
  );

/** one step: done on the server, or a press of his that waits in the browser */
const play = async (at: At, step: string, waiting?: Press[]) => {
  const { dir } = at;
  const id = newId();
  const press = (call: Pick<Press, 'body' | 'call'>) => {
    waiting?.push({
      ...call,
      at:     new Date().toISOString(),
      id,
      design: 'design',
      place:  id,
      says:   step,
    } as Press);

    return waiting !== undefined;
  };
  /** the decision as he sees it when he presses */
  const onPage = async () => {
    const seen = {
      ...(await readDesign(dir)),
      asked:       1,
      screenFiles: '',
      name:        'design',
    };
    const [ decision ] = designInForce(seen, {
      gone:    [],
      presses: waiting ?? [],
    }).decisions;
    if (!decision) throw new Error('no decision');

    return decision;
  };
  const answer = async (said: object) => {
    const body = {
      id:       'ask-1',
      key:      id,
      note:     '',
      pick:     null,
      question: 'ask-1?',
      ...said,
    };
    if (!press({ body, call: 'answer' })) await writeAnswer(dir, body);
  };
  const write = async (by: string, one: object) => {
    const writes = [ { comment: 1, id, ...one } as CommentWrite ];
    if (by === 'dima' && press({ body: { by, writes }, call: 'comments' }))
      return;
    if (by !== 'dima') await designCommentsToAgents(dir).read(by, [ 1 ]);
    expect(await writeDesignComments(dir, by, writes)).toEqual([
      { comment: 1, id },
    ]);
    if (by !== 'dima') at.saw += 1;
  };
  const change = (note: string) => {
    const over = [ at.note ];
    at.note = id;

    return answer({ isReady: true, note, over });
  };
  const [ who = '', ...rest ] = step.split(' ');
  const by = who === 'he' ? 'dima' : who;
  const { saw } = at;
  const open = { address, screen: 'a.dc.html', kind: 'open', text: 'Bigger?' };
  const acts: Record<string, () => unknown> = {
    apply: () =>
      markDecisions(dir, {
        as:        'applied',
        decisions: [ 'ask-1' ],
        version:   'v2',
      }),
    asks:        () => write(by, { ...open, asks: {} }),
    'asks anew': () => write(by, { asks: {}, kind: 'reply', text: 'And now?' }),
    back:        () => change('thin'),
    // as the page presses them: an open decision keeps its tick off
    delete:      async () => {
      const { answer: said, state } = await onPage();
      const hasMore =
        said?.picked !== null || said.youDecide || said.notes.length > 1;
      at.deleted = { key: id, wasTicked: state !== 'open' };
      await answer({ isReady: state !== 'open' && hasMore, over: [ at.note ] });
    },
    undo: async () => {
      const { answer: said, state } = await onPage();
      const isEmpty =
        said?.picked === null && !said.youDecide && said.notes.length === 0;
      const { key, wasTicked } = at.deleted ?? { key: '', wasTicked: false };
      at.note = id;
      await answer({
        isReady: wasTicked && (state !== 'open' || isEmpty),
        note:    'thin',
        over:    [ key ],
      });
    },
    edit:        () => change('thick'),
    'edit more': () => change('thicker'),
    'no file':   () => unlinkSync(join(dir, 'screens/a.dc.html')),
    'no pin':    () => writeFileSync(join(dir, 'screens/a.dc.html'), '<p>x</p>'),
    note:        () => {
      at.note = id;

      return answer({ note: 'thin' });
    },
    opens: () => write(by, open),
    none:  () => answer({ pick: 'none' }),
    other: () => answer({ option: 'y', pick: 1 }),
    pick:  () => answer({ option: 'x', pick: 0 }),
    print: async () => {
      for (const sent of (await readDesignLog(dir)).handovers)
        await markDelivered(dir, sent.id, 1);
    },
    'you decide': () => answer({ pick: 'you decide' }),
    reads:        () => designCommentsToAgents(dir).read(by),
    reopen:       async () => {
      const body = { id: 'ask-1', key: id };
      if (!press({ body, call: 'reopen' })) await reopenDecision(dir, body);
    },
    reopens: () => write(by, { kind: 'reopen', saw }),
    replays: () =>
      write(by, {
        kind: 'reply',
        mark: 'replay',
        saw,
        text: 'another round, please',
      }),
    resolves: () =>
      write(by, { kind: 'resolve', text: '', ...(who === 'he' && { saw }) }),
    says: () =>
      write(
        by,
        saw === 0 && who !== 'he'
          ? open
          : { kind: 'reply', text: `words ${ id }` },
      ),
    'says too': () => write(by, { kind: 'reply', text: 'and that?' }),
    send:       async () => {
      const body = { key: id };
      if (!press({ body, call: 'send' })) await sendToDesigner(dir, id);
    },
    'takes back': () => write(by, { kind: 'remove', saw }),
    'takes off':  () =>
      write(by, {
        kind: 'reply',
        mark: 'off',
        saw,
        text: 'not yet, I take that back',
      }),
    'the rest is answered': () =>
      writeAnswer(dir, { id: 'ask-2', isReady: true, note: '', pick: 0 }),
    'the rest loses its pin': () =>
      writeFileSync(join(dir, 'screens/b.dc.html'), '<p>x</p>'),
    tick:               () => answer({ isReady: true }),
    'tick now':         () => answer({ isReady: true, sendNow: true }),
    ticks:              () => write(by, { kind: 'reply', mark: 'tick', saw, text: 'yes' }),
    'ticks with words': () =>
      write(by, { kind: 'reply', mark: 'tick', saw, text: 'but thin' }),
    untick: () => answer({ isReady: false }),
  };
  const act = acts[ step ] ?? acts[ rest.join(' ') ];
  if (!act) throw new Error(`no step «${ step }»`);
  await act();
};

const address = {
  alike:   1,
  around:  '',
  beside:  { tag: '', words: '' },
  isAlone: true,
  kind:    'button',
  label:   'Play',
  name:    'button «Play»',
  number:  'n1',
  path:    { id: '', name: '', tags: 'main', words: '' },
  place:   1,
  rival:   0,
  shared:  1,
  steps:   'main',
  text:    'Play',
  twins:   1,
};

type Design = Pick<
  Awaited<ReturnType<typeof readDesign>>,
  'decisions' | 'comments' | 'unsent' | 'unsentComments'
>;

interface At {
  /** the note he took away last, for its undo */
  deleted?: { key: string; wasTicked: boolean };
  dir:      string;
  /** the note he said last */
  note:     string;
  /** how many words of agents he has seen */
  saw:      number;
}
