import { expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { Chain } from '@/components/Chain.tsx';

import live from '../../fake-daemon.json';
import type { Config, EngineEntry, Status } from '@/api.ts';

test('every icon-only control names itself and shows one bubble on keyboard focus', async () => {
  await renderChain();
  await openVoiceList();
  // a disabled control takes no focus: the hover walk covers it
  const controls = iconControls().filter(
    (control) => !control.matches(':disabled'),
  );

  expect(controls.length).toBeGreaterThan(10);
  for (const control of controls) {
    control.focus();
    expect(control.getAttribute('aria-label'), control.outerHTML).toBeTruthy();
    // biome-ignore lint/performance/noAwaitInLoops: one control holds the focus at a time
    await expect
      .poll(() => `${control.ariaLabel}: ${openBubble()}`)
      .toBe(`${control.ariaLabel}: ${BUBBLE}`);
    control.blur();
  }
});

test('every icon-only control shows its bubble on hover', async () => {
  await renderChain();
  await openVoiceList();

  let hovered = 0;
  for (const control of iconControls()) {
    // a control under the open voice list takes no pointer, for a person either
    if (isCovered(control)) continue;
    hovered += 1;
    // biome-ignore lint/performance/noAwaitInLoops: one pointer rests on one control at a time
    await userEvent.hover(control);
    await expect
      .poll(() => `${control.ariaLabel}: ${openBubble()}`)
      .toBe(`${control.ariaLabel}: ${BUBBLE}`);
    await userEvent.unhover(control);
  }
  expect(hovered).toBeGreaterThan(10);
});

/* Helpers */
// one bubble open, 24 px tall, 12 px at 500
const BUBBLE = '1 open, 24px 12px 500';

const openBubble = () => {
  const open = document.querySelectorAll<HTMLElement>('[data-hint][data-open]');
  const style = open[0] && getComputedStyle(open[0]);
  return `${open.length} open, ${style?.height} ${style?.fontSize} ${style?.fontWeight}`;
};

const iconControls = () =>
  [...document.querySelectorAll<HTMLElement>('button')].filter(
    (button) => !button.textContent?.trim(),
  );

const isCovered = (control: HTMLElement) => {
  control.scrollIntoView({ block: 'center' });
  const box = control.getBoundingClientRect();
  const top = document.elementFromPoint(
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
  // the open voice list alone may cover a control; anything else on top of one is a miss and reads red
  const list = '[data-slot=popover-content]';
  return Boolean(top?.closest(list)) && !control.closest(list);
};

const noop = () => undefined;

// the lead's voice list, opened from the keyboard: its ♥ per voice is an icon-only control too
const VOICE_BOX = /^elevenlabs voice for en:/u;

const openVoiceList = async () => {
  // by keyboard: a click would end the keyboard focus the walk measures
  page.getByRole('button', { name: VOICE_BOX }).element().focus();
  await userEvent.keyboard('{Enter}');
  expect(
    document.querySelectorAll(
      '[aria-label^="favourite "], [aria-label^="unfavourite "]',
    ).length,
  ).toBeGreaterThan(0);
};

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
