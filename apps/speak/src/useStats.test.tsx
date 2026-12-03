import type { ReactNode } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from '@tanstack/react-query';
import { expect, test, vi } from 'vitest';
import { renderHook } from 'vitest-browser-react';

import { type Status, type Week, api } from '@/api.ts';
import { useStats } from '@/useStats.ts';

test('the week is asked on load, when a read ends, on a newer read and on focus, never otherwise', async () => {
  const stats = vi.spyOn(api, 'stats').mockResolvedValue({} as Week);
  const client = new QueryClient();
  const wrapper = (props: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{props.children}</QueryClientProvider>
  );
  const hook = await renderHook((status?: Status) => useStats(status ?? {}), {
    initialProps: { read: 3, speaking: false } as Status,
    wrapper,
  });
  await expect.poll(() => stats.mock.calls.length).toBe(1);

  await hook.rerender({ read: 3, speaking: false });
  await hook.rerender({ read: 4, speaking: true });
  // a read that starts names a newer number: the one before it ended
  await expect.poll(() => stats.mock.calls.length).toBe(2);

  await hook.rerender({ read: 4, speaking: false });
  await expect.poll(() => stats.mock.calls.length).toBe(3);

  // a short read the poll never saw speaking
  await hook.rerender({ read: 5, speaking: false });
  await expect.poll(() => stats.mock.calls.length).toBe(4);

  await hook.rerender({ speaking: false });
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await expect.poll(() => stats.mock.calls.length).toBe(5);
  focusManager.setFocused(undefined);
  stats.mockRestore();
});
