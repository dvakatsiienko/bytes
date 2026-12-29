import { afterEach, expect, it } from 'vitest';

import {
  homeKey,
  homeReads,
  numbered,
  queryClient,
} from '@/http/home-reads.ts';
import { nextLook, SERVER_AWAY, UnreachableError } from '@/http/index.ts';

afterEach(() => queryClient.clear());

it('asks once more when a press leaves while the very first read is under way', async () => {
  const answers: ((is: { said: string }) => void)[] = [];
  const { QueryObserver } = await import('@tanstack/react-query');
  const observer = new QueryObserver(queryClient, {
    queryFn: () =>
      numbered(
        () =>
          new Promise<{ said: string }>((resolve) => {
            answers.push(resolve);
          }),
      ),
    queryKey: homeKey('map'),
  });
  const end = observer.subscribe(() => {});
  const again = homeReads.again('map');
  expect(answers).toHaveLength(1);
  answers[ 0 ]?.({ said: 'before' });
  await expect.poll(() => answers.length).toBe(2);
  const before = homeReads.last('map');
  answers[ 1 ]?.({ said: 'after' });
  await again;
  expect(observer.getCurrentResult().data?.said).toBe('after');
  expect(homeReads.last('map')).toBeGreaterThan(before);
  end();
});

it('a tab in the background asks as seldom with the server away as with it there', () => {
  const away = new UnreachableError(SERVER_AWAY);
  expect(nextLook(away, true, 3000)).toBe(nextLook(undefined, true, 3000));
  expect(nextLook(away, false, false)).toBeLessThan(5000);
  expect(nextLook(undefined, false, false)).toBe(false);
});
