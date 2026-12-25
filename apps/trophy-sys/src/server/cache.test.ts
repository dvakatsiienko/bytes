import { beforeEach, expect, test, vi } from 'vitest';

import { cacheClear, cached } from './cache.ts';

beforeEach(cacheClear);

test('two callers at once share one read', async () => {
  const load = vi.fn(() => Promise.resolve('library'));

  await Promise.all([ cached('games', load), cached('games', load) ]);

  expect(load).toHaveBeenCalledOnce();
});

test('a failed read is not kept', async () => {
  await expect(
    cached('games', () => Promise.reject(new Error('psn'))),
  ).rejects.toThrow('psn');

  await expect(cached('games', () => Promise.resolve('library'))).resolves.toBe(
    'library',
  );
});

test('a read from before a clear cannot put its old answer back', async () => {
  const old = Promise.withResolvers<string>();
  const waiting = cached('games', () => old.promise);
  cacheClear();
  await cached('games', () => Promise.resolve('new'));

  old.resolve('old');
  await expect(waiting).resolves.toBe('old');

  await expect(cached('games', () => Promise.resolve('again'))).resolves.toBe(
    'new',
  );
});
