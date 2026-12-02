import { expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { Chain } from '@/components/Chain.tsx';

import live from '../../fake-daemon.json';
import type { Config, EngineEntry, Status } from '@/api.ts';

test('every icon-only control names itself and shows one bubble on keyboard focus', async () => {
  await renderChain();
  // a disabled control takes no focus: the hover walk covers it
  const controls = iconControls().filter(
    (control) => !control.matches(':disabled'),
  );

  expect(controls.length).toBeGreaterThan(10);
  for (const control of controls) {
    control.focus();
    expect(control.getAttribute('aria-label'), control.outerHTML).toBeTruthy();
    expect(bubbleOf(control), control.ariaLabel ?? '').toBe(BUBBLE);
    control.blur();
  }
});

test('every icon-only control shows its bubble on hover', async () => {
  await renderChain();

  for (const control of iconControls()) {
    // biome-ignore lint/performance/noAwaitInLoops: one pointer rests on one control at a time
    await userEvent.hover(control);
    expect(bubbleOf(control), control.ariaLabel ?? '').toBe(BUBBLE);
    await userEvent.unhover(control);
  }
});

/* Helpers */
// shown, 24 px tall, 12 px at 500
const BUBBLE = 'flex 24px 12px 500';

const bubbleOf = (control: HTMLElement) => {
  const hint = control.parentElement?.querySelector<HTMLElement>(
    ':scope > [data-hint]',
  );
  if (!hint) return 'no bubble';
  const style = getComputedStyle(hint);
  return `${style.display} ${style.height} ${style.fontSize} ${style.fontWeight}`;
};

const iconControls = () =>
  [...document.querySelectorAll<HTMLElement>('button')].filter(
    (button) => !button.textContent?.trim(),
  );

const noop = () => undefined;

// a lead that plays, a card with no key, a resting card and the off-the-line rows: every icon-only control the
// page draws
const renderChain = () => {
  const config = live.config as Config;
  const status = live.status as Status;
  return render(
    <Chain
      config={config}
      engines={live.voices.engines as EngineEntry[]}
      isDown={false}
      lang='en'
      onChain={noop}
      onFavourite={noop}
      onKey={async () => undefined}
      onPause={noop}
      onPreview={noop}
      onSample={noop}
      onSettings={noop}
      onStop={noop}
      onVoice={noop}
      playing={{ engine: 'elevenlabs', heard: 0.5, isPaused: false }}
      sample='a line of its own'
      sampleDefault='a line to hear'
      saved={config}
      status={{
        ...status,
        engines: {
          ...status.engines,
          fish: { state: 'benched', until: '2099-01-01T00:00:00Z' },
          kokoro: { note: 'no key', state: 'no key' },
        },
      }}
      title='english'
    />,
  );
};
