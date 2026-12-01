import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { Wave } from '@/components/Wave.tsx';

afterEach(() => {
  vi.useRealTimers();
});

test('a wave at rest runs no animation', async () => {
  vi.useFakeTimers();
  await render(<Wave seed='kokoro' />);

  expect(document.getAnimations()).toEqual([]);
});

test('a playing wave sweeps its heard part', async () => {
  await render(<Wave play='playing' seed='kokoro' />);

  expect(document.getAnimations().length).toBe(1);
});
