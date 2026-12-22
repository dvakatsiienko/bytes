import { expect, it, vi } from 'vitest';

import { createDrafts } from './index.ts';

it('keeps the words another tab typed when this one writes', () => {
  const stored = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
  // each tab has a copy of its own, and nobody listens in the second one
  const here = createDrafts('lines');
  const there = createDrafts('lines');
  here.set('one', { key: '1' });
  there.set('two', { key: '2' });
  here.drop('nothing');
  expect(JSON.parse(stored.get('lines') ?? '')).toEqual({
    one: { key: '1' },
    two: { key: '2' },
  });
  vi.unstubAllGlobals();
});
