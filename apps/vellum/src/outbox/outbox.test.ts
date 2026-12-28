import { beforeEach, expect, it, vi } from 'vitest';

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
    body: { by: 'dima', does, id, ...(part ? { at: [ 0, 0 ], part } : {}) },
    call: 'edit',
    id,
    job:  'canvas/map',
    says: does,
  }) as unknown as NewPress;
const locks = {
  request: async (_name: string, _how: object, turn: () => unknown) => turn(),
} as unknown as LockManager;

it('keeps an edit of which the server can’t say yet whether it landed', async () => {
  answers.push({ is: 'unknown', why: 'its file is broken' });
  const outbox = createOutbox(undefined, locks);
  outbox.add(press('e1', 'move', 'b1'));
  const stop = outbox.start(async () => {});
  await vi.waitFor(() =>
    expect(outbox.read().held.get('canvas/map')).toBe('its file is broken'),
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
  const stop = outbox.start(async () => {});
  await vi.waitFor(() => expect(outbox.read().presses).toHaveLength(2));
  const [ edit, step ] = outbox.read().presses;
  expect(edit).toMatchObject({ id: 'e1', refused: 'there is no b2' });
  expect(step).toMatchObject({ behind: edit?.place, id: 'e2' });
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
  const stop = outbox.start(async () => {});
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
  const stop = outbox.start(async () => {});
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
  const stop = outbox.start(async () => {});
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
  const stop = outbox.start(async () => {});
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
  const end = outbox.start(async () => {});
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
  const stop = outbox.start(async () => {});
  await vi.waitFor(() => expect(outbox.read().presses).toHaveLength(2));
  outbox.pressAgain(outbox.read().presses[ 0 ] as Press);
  await vi.waitFor(() => expect(outbox.read().presses).toHaveLength(1));
  expect(outbox.read().presses[ 0 ]).toMatchObject({
    id:      'e3',
    refused: expect.stringContaining('saved already') as string,
  });
  stop();
});

it('keeps a press another tab sent in force till the job is read again, and is sure only of one that tab says landed', async () => {
  const sender = createOutbox(undefined, locks);
  const waiting = { request: () => new Promise(() => {}) };
  const other = createOutbox(undefined, waiting as unknown as LockManager);
  const sure: string[] = [];
  const reads: (() => void)[] = [];
  const end = other.start(({ id }, isSure) => {
    if (isSure) sure.push(id);

    return new Promise<void>((resolve) => {
      reads.push(resolve);
    });
  });
  const landed = () => {
    other.lookAgain();

    return other.read().landed.map(({ id }) => id);
  };
  sender.add(press('e1', 'move', 'b1'));
  sender.add(press('e2', 'move', 'b2'));
  expect(landed()).toEqual([]);
  // gone and with no note, as a tab with an older page leaves what it sent
  sender.throwAway(sender.read().presses[ 1 ] as Press);
  expect(sender.read().landed).toEqual([]);
  expect(landed()).toEqual([ 'e2' ]);
  reads[ 0 ]?.();
  await vi.waitFor(() => expect(landed()).toEqual([]));
  const stop = sender.start(async () => {});
  await vi.waitFor(() => expect(sender.read().presses).toEqual([]));
  expect(landed()).toEqual([ 'e1' ]);
  expect(sure).toEqual([ 'e1' ]);
  end();
  stop();
});
