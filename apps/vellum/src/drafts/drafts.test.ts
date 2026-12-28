import { expect, it, vi } from 'vitest';

import { createDrafts } from './index.ts';

const old = vi.hoisted(() => ({ words: [] as unknown[] }));
vi.mock('../disk/index.ts', () => ({
  oldWords: () => Promise.resolve(old.words),
}));

it('keeps the words another tab typed when this one writes', () => {
  const stored = new Map<string, string>();
  let isFull = false;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (isFull) throw new Error('full');
      stored.set(key, value);
    },
  });
  // each tab has a copy of its own, and nobody listens in the second one
  const here = createDrafts('lines');
  const there = createDrafts('lines');
  here.set('one', { key: '1', text: '' });
  there.set('two', { key: '2', text: '' });
  here.drop('nothing');
  expect(JSON.parse(stored.get('lines') ?? '')).toMatchObject({
    one: { key: '1', text: '' },
    two: { key: '2', text: '' },
  });

  // no room for this one, then there is again: nothing of either tab goes
  isFull = true;
  here.set('three', { key: '3', text: '' });
  isFull = false;
  there.set('four', { key: '4', text: '' });
  here.set('five', { key: '5', text: '' });
  expect(Object.keys(JSON.parse(stored.get('lines') ?? '')).toSorted()).toEqual(
    [ 'five', 'four', 'one', 'three', 'two' ],
  );

  // another tab stores newer words of a line that lives here alone: both are there
  isFull = true;
  here.set('one', { key: '6', text: 'here alone' });
  isFull = false;
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
  there.set('one', { key: '7', text: 'there' });
  here.drop('nothing');
  expect(JSON.parse(stored.get('lines') ?? '')).toMatchObject({
    one: { beside: { key: '6', text: 'here alone' }, key: '7', text: 'there' },
  });
  here.drop('one');
  expect(here.get('one')).toMatchObject({ key: '6', text: 'here alone' });

  // both tabs hold their own words of one line, and the older ones are stored first
  isFull = true;
  here.set('two', { key: '8', text: 'alpha' });
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
  there.set('two', { key: '9', text: 'bravo' });
  isFull = false;
  here.set('six', { key: '10', text: 'mike' });
  there.drop('nothing');
  expect(JSON.parse(stored.get('lines') ?? '')).toMatchObject({
    six: { text: 'mike' },
    two: { beside: { text: 'alpha' }, text: 'bravo' },
  });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** a browser, and so many letters of room in it */
const browser = () => {
  const stored = new Map<string, string>();
  const room = { left: Infinity };
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length - (stored.get(key)?.length ?? 0) > room.left)
        throw new Error('full');
      stored.set(key, value);
    },
  });

  return { all: () => stored.get('lines') ?? '', room };
};
const line = (text: string, key = text) => ({ key, text });

it('keeps the words of two tabs apart till both are stored', () => {
  const { all, room } = browser();
  const here = createDrafts('lines');
  const there = createDrafts('lines');

  // the other tab types on a line that this one has put its own words into meanwhile
  there.set('one', line('abcx'));
  here.now();
  room.left = 0;
  here.set('one', line('mine alone'));
  room.left = Infinity;
  there.set('one', line('abcx y'));
  room.left = 0;
  there.set('one', line('abcx y z'));
  room.left = Infinity;
  here.set('two', line('else'));
  there.set('three', line('more'));
  expect(all()).toContain('mine alone');
  expect(all()).toContain('abcx y z');

  // what the other tab ticks does not come back with the words that stand here alone
  there.set('four', line('ticked'));
  room.left = 0;
  here.set('four', line('long and typed here'));
  room.left = Infinity;
  there.set('four', line('ticked there'));
  room.left = 0;
  here.drop('nothing');
  expect(JSON.stringify(here.get('four'))).toContain('ticked there');
  there.drop('four');
  room.left = Infinity;
  here.drop('nothing');
  expect(all()).toContain('long and typed here');
  expect(all()).not.toContain('ticked there');

  // a save lands after another tab's newer words came before the saved ones
  room.left = 0;
  here.set('eight', line('saved'));
  room.left = Infinity;
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
  there.set('eight', line('newer'));
  room.left = 0;
  here.set('nine', line('y'));
  here.settle('eight', line('saved'));
  room.left = Infinity;
  here.drop('nothing');
  expect(all()).toContain('newer');
  expect(all()).not.toContain('saved');

  // a long line with no room holds up no short one
  room.left = 60;
  here.set('ten', line('w'.repeat(500)));
  here.drop('eight');
  room.left = 100;
  here.set('short', line('s'));
  expect(all()).not.toContain('newer');
  expect(all()).toContain('short');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('brings back no words that were ticked beside others', () => {
  const { all, room } = browser();
  const here = createDrafts('lines');
  const there = createDrafts('lines');
  let time = Date.now();
  vi.spyOn(Date, 'now').mockImplementation(() => (time += 10));

  // stored behind the other tab's newer words, and saved only then
  room.left = 0;
  here.set('one', line('saved'));
  room.left = Infinity;
  there.set('one', line('newer'));
  here.set('two', line('more'));
  expect(here.get('one')).toMatchObject({
    beside: line('saved'),
    key:    'newer',
  });
  here.settle('one', line('saved'));
  expect(all()).not.toContain('saved');

  // typed over the first of two texts with no room, while the other tab ticks both
  room.left = 0;
  here.set('three', line('ticked last'));
  room.left = Infinity;
  there.set('three', line('ticked first'));
  here.set('two', line('more yet'));
  room.left = 0;
  here.set('three', line('typed over the first of them'));
  room.left = Infinity;
  there.drop('three');
  there.drop('three');
  expect(all()).not.toContain('ticked');
  here.set('two', line('and more'));
  expect(all()).toContain('typed over the first of them');
  expect(all()).not.toContain('ticked');

  // a text that another one only happens to have in it is his own
  room.left = 0;
  here.set('five', line('call'));
  room.left = Infinity;
  there.set('five', line('recall'));
  here.set('two', line('and yet more'));
  here.drop('five');
  expect(here.get('five')).toMatchObject(line('call'));

  // typed on from the other, a blank before it or not
  room.left = 0;
  here.set('seven', line(' two'));
  room.left = Infinity;
  there.set('seven', line(' two words'));
  here.set('two', line('and yet some more'));
  expect(here.get('seven')?.key).toBe(' two words');
  expect(here.get('seven')).not.toHaveProperty('beside');

  // saved, while the other tab typed on from it
  room.left = 0;
  here.set('six', line('abc'));
  room.left = Infinity;
  there.set('six', line('abc def'));
  room.left = 0;
  here.set('two', line('and yet more than that'));
  here.settle('six', line('abc'));
  expect(here.get('six')).toMatchObject(line('abc def'));
  there.drop('six');
  room.left = Infinity;
  here.set('two', line('done'));
  expect(here.get('six')).toBeUndefined();

  // two texts of one key, as a part's line in two tabs has them
  room.left = 0;
  here.set('four', line('in this tab', 'part'));
  room.left = Infinity;
  there.set('four', line('in that one', 'part'));
  room.left = 0;
  here.set('four', line('in that one, and longer', 'part'));
  here.drop('four');
  expect(here.get('four')).toMatchObject({ text: 'in this tab' });
  expect(here.get('four')?.key).not.toBe('part');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** a page as it opens, once it has read the old store */
const opened = async () => {
  const drafts = createDrafts('lines');
  await new Promise((resolve) => {
    setTimeout(resolve);
  });

  return drafts;
};

it('takes a line of the old store in once, though a longer one has its words', async () => {
  const { room } = browser();
  vi.stubGlobal('indexedDB', {});
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', new EventTarget());
  old.words = [[[ 'lines', 'one' ], { at: 20, ...line('abc') }]];
  createDrafts('lines').set('one', line('abcd'));
  const here = await opened();
  here.settle('one', line('abcd'));
  expect((await opened()).get('one')).toBeUndefined();

  // his own line has its words, and another tab takes it in and ticks it
  old.words = [[[ 'lines', 'two' ], { at: 20, ...line('old') }]];
  room.left = 0;
  const first = createDrafts('lines');
  first.set('two', line('older'));
  await new Promise((resolve) => {
    setTimeout(resolve);
  });
  room.left = Infinity;
  const second = await opened();
  second.drop('two');
  first.set('three', line('any'));
  expect(first.get('two')).toMatchObject(line('older'));

  // with no room here, and another tab takes it in and ticks it
  old.words = [[[ 'lines', 'five' ], { at: 20, ...line('ticked there') }]];
  room.left = 0;
  const third = await opened();
  expect(third.get('five')).toMatchObject(line('ticked there'));
  room.left = Infinity;
  (await opened()).drop('five');
  third.set('three', line('any more'));
  expect(third.get('five')).toBeUndefined();

  // typed over it and saved, while another tab typed on from that
  old.words = [[[ 'lines', 'six' ], { at: 20, ...line('zero') }]];
  room.left = 0;
  const fourth = await opened();
  fourth.set('six', line('abc'));
  room.left = Infinity;
  old.words = [];
  const fifth = await opened();
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
  fifth.set('six', line('abc def'));
  room.left = 0;
  fourth.set('three', line('any more than that'));
  fourth.settle('six', line('abc'));
  fifth.drop('six');
  room.left = Infinity;
  fourth.set('three', line('done'));
  expect(fourth.get('six')).toBeUndefined();
  vi.restoreAllMocks();

  // thrown away there: that counts once, and not for what stood beside it
  old.words = [[[ 'lines', 'four' ], { at: 50, isGone: true }]];
  localStorage.setItem(
    'lines',
    JSON.stringify({
      four: { at: 45, beside: { at: 30, ...line('stays') }, ...line('goes') },
    }),
  );
  await opened();
  expect((await opened()).get('four')).toMatchObject(line('stays'));
  vi.unstubAllGlobals();
});
