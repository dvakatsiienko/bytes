import { beforeEach, describe, expect, it, vi } from 'vitest';

import { placeOfDecision } from '@/outbox/in-force.ts';
import type { NewPress, Press } from '@/outbox/outbox.ts';
import { createOutbox } from '@/outbox/outbox.ts';

/** a page, as far as what the outbox leans on looks at one as it loads */
vi.hoisted(() => {
  Object.assign(globalThis, {
    location: {
      href:     'http://localhost/',
      origin:   'http://localhost',
      pathname: '/',
    },
    window: { addEventListener: () => {}, removeEventListener: () => {} },
  });
});

/** the browser's own store, as far as the outbox goes */
class Kept {
  getItem(key: string) {
    return (this as Record<string, unknown>)[ key ] ?? null;
  }
  removeItem(key: string) {
    delete (this as Record<string, unknown>)[ key ];
  }
  setItem(key: string, value: string) {
    (this as Record<string, unknown>)[ key ] = value;
  }
}

const answers: object[] = [];
beforeEach(() => {
  answers.length = 0;
  vi.stubGlobal('localStorage', new Kept());
  vi.stubGlobal('fetch', async () => Response.json(answers.shift() ?? SAVED));
});
const SAVED = { also: [], edit: 'x', is: 'saved' };
const press = (id: string, does: string, part?: string) =>
  ({
    body:   { by: 'dima', does, id, ...(part ? { at: [ 0, 0 ], part } : {}) },
    call:   'edit',
    id,
    design: 'blueprint/map',
    says:   does,
  }) as unknown as NewPress;
const locks = {
  request: async (_name: string, _how: object, turn: () => unknown) => turn(),
} as unknown as LockManager;

it('keeps an edit of which the server can’t say yet whether it landed', async () => {
  answers.push({ is: 'unknown', why: 'its file is broken' });
  const outbox = createOutbox(undefined, locks);
  outbox.add(press('e1', 'move', 'b1'));
  const stop = outbox.start();
  await vi.waitFor(() =>
    expect(outbox.read().held.get('blueprint/map')).toBe('its file is broken'),
  );
  expect(outbox.read().presses.map(({ id }) => id)).toEqual([ 'e1' ]);
  stop();
});

it('sends no step back behind a refused edit, and goes on with the next edit', async () => {
  answers.push({ is: 'refused', why: 'there is no b2' });
  const outbox = createOutbox(undefined, locks);
  outbox.add(press('e1', 'move', 'b2'));
  outbox.add(press('e2', 'undo'));
  outbox.add(press('e3', 'move', 'b1'));
  const stop = outbox.start();
  await vi.waitFor(() => expect(outbox.read().presses).toHaveLength(2));
  const [ edit, step ] = outbox.read().presses;
  expect(edit).toMatchObject({ id: 'e1', refused: 'there is no b2' });
  expect(step).toMatchObject({ behind: edit?.place, id: 'e2' });
  stop();
});

it('holds no tick of another decision behind a refused one, only what wakes', async () => {
  vi.stubGlobal('fetch', async (_path: string, { body }: RequestInit) =>
    String(body).includes('"id":"ask-1"')
      ? Response.json(
          { error: 'ask-1 decisions something else now' },
          { status: 400 },
        )
      : Response.json(SAVED),
  );
  const outbox = createOutbox(undefined, locks);
  const tick = (id: string, more = {}) =>
    ({
      body:   { id, isReady: true, note: '', pick: null, ...more },
      call:   'answer',
      id:     `tick ${ id }`,
      design: 'speak',
      says:   `tick ${ id }`,
    }) as unknown as NewPress;

  for (const one of [
    tick('ask-1'),
    tick('ask-2'),
    tick('ask-3', { sendNow: true }),
  ])
    outbox.add(one);
  const stop = outbox.start();
  await vi.waitFor(() => expect(outbox.read().presses).toHaveLength(2));
  const [ refused, wake ] = outbox.read().presses;
  expect(wake).toMatchObject({ behind: refused?.place, id: 'tick ask-3' });
  stop();
});

it('throws an edit away with the steps back behind it, before it is refused too, and has them all again', async () => {
  const outbox = createOutbox(undefined, locks);

  for (const [ index, does ] of [ 'move', 'move', 'undo', 'move' ].entries())
    outbox.add(press(`e${ index }`, does, does === 'move' ? 'b1' : undefined));
  const ids = () => outbox.read().presses.map(({ id }) => id);
  const undo = outbox.throwAway(outbox.read().presses[ 1 ] as Press);
  expect(ids()).toEqual([ 'e0', 'e3' ]);
  undo();
  expect(ids()).toEqual([ 'e0', 'e1', 'e2', 'e3' ]);
});

it('stops no step behind one that found nothing to go to', async () => {
  answers.push(SAVED, {
    is:      'refused',
    isEmpty: true,
    why:     'there is no undo of yours to take back',
  });
  const outbox = createOutbox(undefined, locks);
  outbox.add(press('e1', 'move', 'b1'));
  outbox.add(press('e2', 'redo'));
  outbox.add(press('e3', 'undo'));
  const stop = outbox.start();
  await vi.waitFor(() =>
    expect(outbox.read().presses.map(({ id }) => id)).toEqual([ 'e2' ]),
  );
  stop();
});

it('brings an edit back with its steps behind it, once a later one on the same part is saved', async () => {
  const outbox = createOutbox(undefined, locks);
  outbox.add(press('e1', 'move', 'b1'));
  outbox.add(press('e2', 'undo'));
  outbox.add(press('e3', 'move', 'b1'));
  const undo = outbox.throwAway(outbox.read().presses[ 0 ] as Press);
  const stop = outbox.start();
  await vi.waitFor(() => expect(outbox.read().presses).toEqual([]));
  undo();
  const [ edit, step ] = outbox.read().presses;
  expect(edit?.refused).toContain('saved already');
  expect(step).toMatchObject({ behind: edit?.place, id: 'e2' });
  stop();
});

it('sends no step back again over an edit that was saved since he threw it away', async () => {
  const outbox = createOutbox(undefined, locks);
  outbox.add(press('e1', 'undo'));
  outbox.add(press('e2', 'move', 'b1'));
  const undo = outbox.throwAway(outbox.read().presses[ 0 ] as Press);
  const stop = outbox.start();
  await vi.waitFor(() => expect(outbox.read().presses).toEqual([]));
  undo();
  expect(outbox.read().presses).toMatchObject([
    { id: 'e1', refused: expect.stringContaining('saved already') as string },
  ]);
  stop();
});

it('brings a step back stopped once an edit after it was saved, and as it was after a comment alone', async () => {
  const outbox = createOutbox(undefined, locks);
  outbox.add(press('e1', 'move', 'b1'));
  outbox.add(press('e2', 'move', 'b2'));
  outbox.add(press('e3', 'undo'));
  const undo = outbox.throwAway(outbox.read().presses[ 0 ] as Press);
  const stop = outbox.start();
  await vi.waitFor(() => expect(outbox.read().presses).toEqual([]));
  stop();
  undo();
  const [ edit, step ] = outbox.read().presses;
  expect(edit).not.toHaveProperty('refused');
  expect(step?.refused).toContain('saved already');
  outbox.throwAway(edit as Press);
  outbox.throwAway(step as Press);

  outbox.add(press('e4', 'undo'));
  const again = outbox.throwAway(outbox.read().presses[ 0 ] as Press);
  answers.push([]);
  outbox.add({
    ...press('f1', 'reply'),
    body: { by: 'dima', writes: [{ comment: 7, id: 'f1', kind: 'reply' }] },
    call: 'comments',
  } as unknown as NewPress);
  const end = outbox.start();
  await vi.waitFor(() => expect(outbox.read().presses).toEqual([]));
  end();
  again();
  expect(outbox.read().presses[ 0 ]).not.toHaveProperty('refused');
});

it('presses a refused edit again without the step behind it, once a later one was saved', async () => {
  answers.push({ is: 'refused', why: 'its file is broken' });
  const outbox = createOutbox(undefined, locks);
  outbox.add(press('e1', 'move', 'b1'));
  outbox.add(press('e2', 'move', 'b2'));
  outbox.add(press('e3', 'undo'));
  const stop = outbox.start();
  await vi.waitFor(() => expect(outbox.read().presses).toHaveLength(2));
  outbox.pressAgain(outbox.read().presses[ 0 ] as Press);
  await vi.waitFor(() => expect(outbox.read().presses).toHaveLength(1));
  expect(outbox.read().presses[ 0 ]).toMatchObject({
    id:      'e3',
    refused: expect.stringContaining('saved already') as string,
  });
  stop();
});

describe('a press that leaves the browser', () => {
  /** a page that sends nothing itself, and the number of the read it shows */
  const shownPage = () => {
    const shown = { asked: 0 };
    const again = vi.fn(async () => {});
    const page = createOutbox(
      undefined,
      { request: () => new Promise(() => {}) } as unknown as LockManager,
      { again, last: () => shown.asked, storeId: () => undefined },
    );
    const gone = () => {
      page.lookAgain();

      return page.read().gone.map(({ press: { id } }) => id);
    };

    return { again, end: page.start(), gone, page, shown };
  };
  const letGo = (id: string) => {
    for (const key of Object.keys(localStorage))
      if (key.startsWith('unsent-press/') && key.endsWith(id))
        localStorage.removeItem(key);
  };

  it('stays in force till a read that was asked for later, with no word from the tab that sent it', () => {
    const { again, end, gone, page, shown } = shownPage();
    page.add(press('e1', 'move', 'b1'));
    page.add(press('e2', 'move', 'b2'));
    expect(gone()).toEqual([]);
    letGo('e1');
    expect(gone()).toEqual([ 'e1' ]);
    expect(again).toHaveBeenCalledExactlyOnceWith('blueprint/map');
    const left = page.read().gone[ 0 ]?.at ?? 0;
    // asked for before it left, and heard after
    shown.asked = left - 1;
    expect(gone()).toEqual([ 'e1' ]);
    letGo('e2');
    shown.asked = left + 0.5;
    expect(gone()).toEqual([ 'e2' ]);
    end();
  });

  it('never landed when he threw it away, here or in another tab, and is back with his undo', async () => {
    const one = shownPage();
    const other = shownPage();
    one.page.add(press('e1', 'move', 'b1'));
    expect(other.gone()).toEqual([]);
    const undo = one.page.throwAway(one.page.read().presses[ 0 ] as Press);
    expect(one.gone()).toEqual([]);
    await vi.waitFor(() => expect(other.gone()).toEqual([]));
    undo();
    await vi.waitFor(() => {
      expect(other.gone()).toEqual([]);
      expect(other.page.read().presses).toHaveLength(1);
    });
    // his undo counts there too
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    letGo('e1');
    expect(other.gone()).toEqual([ 'e1' ]);
    one.end();
    other.end();
  });

  it('is not in force once it is refused, whichever tab heard that', async () => {
    answers.push({ is: 'refused', why: 'there is no b2' });
    const { end, gone, page } = shownPage();
    const sender = createOutbox(undefined, locks);
    page.add(press('e1', 'move', 'b2'));
    const stop = sender.start();
    await vi.waitFor(() =>
      expect(sender.read().presses[ 0 ]).toHaveProperty('refused'),
    );
    expect(gone()).toEqual([]);
    sender.throwAway(sender.read().presses[ 0 ] as Press);
    expect(gone()).toEqual([]);
    end();
    stop();
  });
});

it('a refused press on `ask-60` still has its question once the list says `decision-60`', () => {
  const decisions = [
    { id: 'decision-60', isMoved: false, question: 'this one?' },
  ];
  expect(
    placeOfDecision(decisions, { id: 'ask-60', question: 'this one?' }),
  ).toBe('here');
  expect(
    placeOfDecision(decisions, { id: 'ask-60', question: 'another?' }),
  ).toBe('gone');
  expect(placeOfDecision(decisions, { id: 'ask-61' })).toBe('gone');
});
