import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';

import { Chain } from '@/components/Chain.tsx';

import live from '../../fake-daemon.json';
import type { Config, EngineEntry, Status } from '@/api.ts';

afterEach(async () => {
  vi.useRealTimers();
  // vitest's own window, for a test that sets none
  await page.viewport(414, 896);
});

test('a chain at rest runs no animation', async () => {
  vi.useFakeTimers();
  const config = live.config as Config;
  const status = live.status as Status;
  await render(
    <Chain
      config = { config }
      engines = { live.voices.engines as EngineEntry[] }
      isDown = { false }
      lang = 'en'
      sample = 'a line to hear'
      sampleDefault = 'a line to hear'
      saved = { config }
      title = 'english'
      // a resting card beside the live ones: its meter is still too
      status = {{
        ...status,
        engines: {
          ...status.engines,
          fish: { state: 'benched', until: '2099-01-01T00:00:00Z' },
        },
      }}
      onChain = { noop }
      onFavourite = { noop }
      onKey = { async () => undefined }
      onPause = { noop }
      onPreview = { noop }
      onSample = { noop }
      onSettings = { noop }
      onStop = { noop }
      onVoice = { noop }
    />,
  );

  expect(document.querySelectorAll('[data-engine]').length).toBeGreaterThan(3);
  expect(document.querySelector('[data-look=rest]')).not.toBeNull();
  expect(document.getAnimations()).toEqual([]);
});

test.each([
  [ 'restarting', "can't read right now", {}],
  [ "can't read right now", 'restarting', { note: "can't read right now" }],
])(
  'a benched engine with no time to come back says «%s»',
  async (says, never, benched) => {
    const status = live.status as Status;
    const engines = {
      ...status.engines,
      fish:   { state: 'benched', until: '2099-01-01T00:00:00Z' },
      kokoro: { state: 'benched', ...benched },
    } satisfies Status[ 'engines' ];

    await render(
      <Chain
        config = { live.config as Config }
        engines = { live.voices.engines as EngineEntry[] }
        isDown = { false }
        lang = 'en'
        sample = 'a line to hear'
        sampleDefault = 'a line to hear'
        saved = { live.config as Config }
        status = {{ ...status, engines }}
        title = 'english'
        onChain = { noop }
        onFavourite = { noop }
        onKey = { async () => undefined }
        onPause = { noop }
        onPreview = { noop }
        onSample = { noop }
        onSettings = { noop }
        onStop = { noop }
        onVoice = { noop }
      />,
    );
    const line = (engine: string) =>
      document.querySelector(`[data-engine=${ engine }]`)?.textContent;

    expect(line('kokoro')).toContain(says);
    expect(line('kokoro')).not.toContain(never);
    expect(line('kokoro')).not.toContain('back');
    expect(line('fish')).toContain('back');
    expect(line('fish')).not.toContain('restarting');
  },
);

test('an off-the-line row keeps ▶ in place when its preview plays', async () => {
  const config = live.config as Config;
  const status = live.status as Status;
  const chain = (playing?: { engine: 'speechify'; isPaused: boolean }) => (
    <Chain
      config = { config }
      engines = { live.voices.engines as EngineEntry[] }
      isDown = { false }
      lang = 'en'
      playing = { playing }
      sample = 'a line to hear'
      sampleDefault = 'a line to hear'
      saved = { config }
      status = { status }
      title = 'english'
      onChain = { noop }
      onFavourite = { noop }
      onKey = { async () => undefined }
      onPause = { noop }
      onPreview = { noop }
      onSample = { noop }
      onSettings = { noop }
      onStop = { noop }
      onVoice = { noop }
    />
  );
  const left = (name: RegExp) =>
    screen.getByRole('button', { name }).element().getBoundingClientRect().left;
  const screen = await render(chain());
  const atRest = left(PREVIEW_SPEECHIFY);

  await screen.rerender(chain({ engine: 'speechify', isPaused: false }));
  expect(left(PAUSE_SPEECHIFY)).toBe(atRest);
});

test('an engine off the line never says «live», and still says what holds it back', async () => {
  const badge = async (state: 'live' | 'no key') => {
    const status = live.status as Status;
    const screen = await render(
      <Chain
        config = { live.config as Config }
        engines = { live.voices.engines as EngineEntry[] }
        isDown = { false }
        lang = 'en'
        sample = 'a line to hear'
        sampleDefault = 'a line to hear'
        saved = { live.config as Config }
        title = 'english'
        status = {{
          ...status,
          engines: { ...status.engines, speechify: { state } },
        }}
        onChain = { noop }
        onFavourite = { noop }
        onKey = { async () => undefined }
        onPause = { noop }
        onPreview = { noop }
        onSample = { noop }
        onSettings = { noop }
        onStop = { noop }
        onVoice = { noop }
      />,
    );
    const text = document.querySelector('[data-look=off]')?.textContent;
    await screen.unmount();

    return text;
  };

  expect(await badge('live')).not.toContain('live');
  expect(await badge('no key')).toContain('no key');
});

test("every card stays inside the page's 552 px column", async () => {
  // the narrowest window that keeps the wide rows: an off-the-line row's wave and words, the lead's three columns. the
  // page's column is 48 less
  await page.viewport(600, 900);
  const config = live.config as Config;
  const screen = await render(
    <div style = {{ width: 552 }}>
      <Chain
        config = { config }
        engines = { live.voices.engines as EngineEntry[] }
        isDown = { false }
        lang = 'en'
        sample = 'a line to hear'
        sampleDefault = 'a line to hear'
        saved = { config }
        status = { live.status as Status }
        title = 'english'
        onChain = { noop }
        onFavourite = { noop }
        onKey = { async () => undefined }
        onPause = { noop }
        onPreview = { noop }
        onSample = { noop }
        onSettings = { noop }
        onStop = { noop }
        onVoice = { noop }
      />
    </div>,
  );
  const column =
    screen.container.firstElementChild?.getBoundingClientRect().right ?? 0;
  const pastColumn = [
    ...screen.container.querySelectorAll('[data-engine] *'),
  ].filter((node) => node.getBoundingClientRect().right > column + 0.5);

  expect(screen.container.querySelector('[data-look=lead]')).not.toBeNull();
  expect(pastColumn.map((node) => node.outerHTML.slice(0, 80))).toEqual([]);
});

test("the lead's voice picker keeps its 208 px when the window has room", async () => {
  await page.viewport(1280, 900);
  const config = live.config as Config;
  const screen = await render(
    <div style = {{ width: 1120 }}>
      <Chain
        config = { config }
        engines = { live.voices.engines as EngineEntry[] }
        isDown = { false }
        lang = 'en'
        sample = 'a line to hear'
        sampleDefault = 'a line to hear'
        saved = { config }
        status = { live.status as Status }
        title = 'english'
        onChain = { noop }
        onFavourite = { noop }
        onKey = { async () => undefined }
        onPause = { noop }
        onPreview = { noop }
        onSample = { noop }
        onSettings = { noop }
        onStop = { noop }
        onVoice = { noop }
      />
    </div>,
  );
  const picker = screen.container.querySelector(
    '[data-look=lead] button[aria-haspopup]',
  );

  expect(picker?.getBoundingClientRect().width).toBe(208);
});

const PREVIEW_SPEECHIFY = /^preview speechify/iu;
const PAUSE_SPEECHIFY = /^pause speechify/iu;
const noop = () => undefined;
