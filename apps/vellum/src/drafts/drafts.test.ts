import { expect, it, vi } from 'vitest';

import { createDrafts } from './index.ts';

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
  vi.unstubAllGlobals();
});
