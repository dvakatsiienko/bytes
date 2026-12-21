import type { ReactNode } from 'react';
import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vitest';
import { renderHook } from 'vitest-browser-react';

import { api, type Week } from '@/api.ts';
import { useStats } from '@/useStats.ts';

afterEach(() => {
  vi.useRealTimers();
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
});

test('the week is asked on load, again every five seconds, and when the tab comes back', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const stats = vi.spyOn(api, 'stats').mockResolvedValue({} as Week);
  const client = new QueryClient();
  const wrapper = (props: { children: ReactNode }) => (
    <QueryClientProvider client = { client }>{ props.children }</QueryClientProvider>
  );
  await renderHook(() => useStats(), { wrapper });
  await expect.poll(() => stats.mock.calls.length).toBe(1);

  // a read that ended unseen by the status poll still shows within the next ask
  await vi.advanceTimersByTimeAsync(5000);
  await expect.poll(() => stats.mock.calls.length).toBe(2);

  // a hidden tab asks nothing
  focusManager.setFocused(false);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(stats.mock.calls.length).toBe(2);

  focusManager.setFocused(true);
  await expect.poll(() => stats.mock.calls.length).toBe(3);
});
