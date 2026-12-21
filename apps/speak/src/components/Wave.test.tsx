import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { Wave, WaveformContext } from '@/components/Wave.tsx';

afterEach(() => {
  vi.useRealTimers();
});

test('a wave at rest runs no animation', async () => {
  vi.useFakeTimers();
  await render(<Wave seed = 'kokoro' />);

  expect(document.getAnimations()).toEqual([]);
});

test('a playing wave lights the share of the read that was heard', async () => {
  const screen = await render(
    <Wave heard = { 0.25 } play = 'playing' seed = 'kokoro' />,
  );
  const heard = screen.container.querySelector('[data-heard]') as HTMLElement;

  expect(heard.style.clipPath).toBe('inset(0px 75% 0px 0px)');
});

test("a wave with no style of its own draws the settings' waveform", async () => {
  const screen = await render(
    <WaveformContext value = 'blocks'>
      <Wave seed = 'kokoro' />
    </WaveformContext>,
  );

  expect(
    screen.container
      .querySelector('[data-waveform]')
      ?.getAttribute('data-waveform'),
  ).toBe('blocks');
});

test('a wave in a wide box draws bars to its right edge', async () => {
  const screen = await render(
    <div style = {{ height: 40, width: 900 }}>
      <Wave seed = 'system' />
    </div>,
  );
  const box = screen.container.querySelector('[data-waveform]') as HTMLElement;

  await expect
    .poll(() => {
      const last =
        [ ...box.querySelectorAll('i') ].at(-1)?.getBoundingClientRect().right ??
        0;

      return box.getBoundingClientRect().right - last;
    })
    .toBeLessThan(3);
});
