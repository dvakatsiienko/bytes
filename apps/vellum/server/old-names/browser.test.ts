import { expect, it, vi } from 'vitest';

import later from './browser-later.json' with { type: 'json' };
import browser from './browser.json' with { type: 'json' };

/** a browser as the build before the names changed left it, frozen; and one a tab of that build still writes into */
class Kept {
  constructor(lines: object) {
    Object.assign(this, lines);
  }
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
const nowhere = { addEventListener: () => {}, removeEventListener: () => {} };
const textOf = (store: Kept) => JSON.stringify(Object.entries(store));

vi.stubGlobal('window', nowhere);
vi.stubGlobal('location', {
  href:     'http://localhost/',
  origin:   'http://localhost',
  pathname: '/',
});
const { createDrafts } = await import('@/drafts');
const { createOutbox } = await import('@/outbox/outbox.ts');
const { noteAsComment } = await import('@/outbox/note-as-comment.ts');
const { nameInOurs } = await import('../../wire/old-names.ts');

it('has his half-typed words in their line, and once sent they stay gone', () => {
  const local = new Kept(browser.local);
  vi.stubGlobal('localStorage', local);
  const line = nameInOurs('canvas/map/reply/1');
  const page = createDrafts('unsaved-comments');
  const typed = page.get(line);
  expect(typed?.text).toBe('and lower, too');
  expect(Object.values(typed ?? {})).toContain(nameInOurs('canvas/map'));

  // a tab of the build before shares this browser, and finds what is typed here by the names it knows
  if (!typed) throw new Error('it is gone');
  page.set(line, { ...typed, text: 'and lower, too, he typed on' });
  const shared = JSON.parse(
    local.getItem('unsaved-comments') as string,
  ) as object;
  expect(Object.keys(shared)).toContain('canvas/map/reply/1');
  expect(JSON.stringify(shared)).toContain('"canvas/map"');
  expect(JSON.stringify(shared)).not.toMatch(/blueprint|"design"/u);

  page.drop(line);
  expect(textOf(local)).not.toContain('and lower, too');
  expect(createDrafts('unsaved-comments').get(line)).toBeUndefined();
});

it('leaves the name of an element in a design alone, beside words about a drawing', () => {
  const local = new Kept({});
  vi.stubGlobal('localStorage', local);
  const page = createDrafts<{ key: string; text: string; to: object }>('lines');
  const element = { address: { name: 'screen: Home' } };
  page.set('shop/open/1', { key: '1', text: 'this one', to: element });
  page.set('blueprint/map/open/1', {
    key:  '2',
    text: 'and there',
    to:   { called: 'a screen with no words', spot: { part: 'd1' } },
  });
  const shared = local.getItem('lines') as string;
  expect(shared).toContain('"screen: Home"');
  expect(shared).toContain('"a board with no words"');
  expect(createDrafts('lines').get('shop/open/1')).toMatchObject({
    to: element,
  });
});

it('has what a tab of each build typed in one line', () => {
  const words = (text: string, at: number) => ({ at, key: text, text });
  vi.stubGlobal(
    'localStorage',
    new Kept({
      lines: JSON.stringify({
        'blueprint/map/reply/1': words('of the new one', 1),
        'canvas/map/reply/1':    words('of the old one', 2),
      }),
    }),
  );
  const page = createDrafts('lines');
  const line = nameInOurs('canvas/map/reply/1');
  expect(page.get(line)?.text).toBe('of the old one');
  page.drop(line);
  expect(page.get(line)?.text).toBe('of the new one');
});

it('takes no line of a part that a tab of the build before writes in', async () => {
  const request = (
    name: string,
    _how: object,
    turn: (lock: object | null) => unknown,
  ) =>
    Promise.resolve(
      turn(name === 'vellum-line/canvas/map/part/b4' ? null : {}),
    );
  vi.stubGlobal('navigator', { locks: { request } });
  const { holdPartDraft } = await import('@/blueprint/part-drafts.ts');
  expect(await holdPartDraft('blueprint/map/part/b4')).toBe(false);
  expect(await holdPartDraft('blueprint/map/part/b5')).toBe(true);
  vi.stubGlobal('navigator', undefined);
});

it('has the presses that were not sent, and knows what landed', async () => {
  const local = new Kept(browser.local);
  // an edit of the drawing landed there after the one that waits
  local.setItem('landed-press/canvas/map', JSON.stringify({ b2: '009' }));
  vi.stubGlobal('localStorage', local);
  const sent: unknown[] = [];
  const outbox = createOutbox(
    (press) => {
      sent.push(Object.values(press));

      return Promise.resolve(undefined);
    },
    {
      request: (_name: string, _how: object, turn: () => unknown) => turn(),
    } as unknown as LockManager,
    { again: () => Promise.resolve(), last: () => 0 } as never,
  );
  const [ answer, edit ] = outbox.read().presses;
  expect(answer?.says).toBe('pick «three» on ask-2');
  expect(edit?.says).toBe('delete b2');
  if (!edit) throw new Error('it is gone');
  outbox.throwAway(edit)();
  expect(
    outbox.read().presses.find(({ id }) => id === edit.id)?.refused,
  ).toContain('saved already');
  // that tab sends what waits here: a press with no `job` would be refused by it
  expect(textOf(local)).toContain(String.raw`\"job\":\"canvas/map\"`);
  expect(textOf(local)).not.toMatch(/"design|blueprint/u);

  const stop = outbox.start();
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[ 0 ]).toContain('shop');
  stop();
  expect(Object.keys(local)).toContain('landed-press/shop');
  expect(textOf(local)).not.toContain('pick «three»');
});

/** what the build after this one left, made by its own writer: a decision is `decision` there, and his words hold both names */
it('has all that waits in a browser of the build after it, for the way back', () => {
  vi.stubGlobal('localStorage', new Kept(later));
  // what this build's own writer calls it
  const [ written ] = noteAsComment({
    decision: 'ask-7',
    id:       'n1',
    question: 'q?',
    round:    1,
    screen:   'a.dc.html',
    text:     'x',
  }).body.writes;
  const [ field = '' ] =
    Object.entries(written ?? {}).find(
      ([ , value ]) => typeof value === 'object',
    ) ?? [];
  const his =
    'keep "decision": and "ask": as they are, {"ask":"ask-9","decision":"x"} too';
  const linesIn = (store: string) =>
    Object.values(createDrafts(store).now()).map(
      (line) => line as typeof line & Record<string, unknown>,
    );
  expect(
    linesIn('unsaved-notes').map((line) => [ line[ field ], line.text ]),
  ).toEqual([
    [ 'decision-60', his ],
    [ 'ask-2', 'three, for the high wall' ],
  ]);
  // the given note he was changing
  expect(linesIn('unsaved-notes')[ 1 ]?.over).toEqual([
    linesIn('unsaved-notes')[ 1 ]?.edits,
  ]);
  expect(linesIn('unsaved-comments').map(({ text }) => text)).toEqual([
    `lamp ${ his }`,
  ]);
  const { presses } = createOutbox(undefined, {} as LockManager).read();
  expect(presses.map(({ body, text }) => [ body, text ])).toMatchObject([
    [{ id: 'ask-1', note: `answer ${ his }` }, `answer ${ his }` ],
    [
      { writes: [{ [ field ]: { id: 'ask-3' }, text: `comment ${ his }` }] },
      `comment ${ his }`,
    ],
  ]);
  // and the word of the build before
  vi.stubGlobal('localStorage', new Kept(browser.local));
  expect(linesIn('unsaved-notes').map((line) => line[ field ])).toEqual([
    'ask-2',
  ]);
});
