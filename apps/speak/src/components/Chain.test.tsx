import { afterEach, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { Chain } from '@/components/Chain.tsx';

import live from '../../fake-daemon.json';
import type { Config, EngineEntry, Status } from '@/api.ts';

afterEach(() => {
  vi.useRealTimers();
});

test('a chain at rest runs no animation', async () => {
  vi.useFakeTimers();
  const config = live.config as Config;
  const status = live.status as Status;
  await render(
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
      sample='a line to hear'
      sampleDefault='a line to hear'
      saved={config}
      // a resting card beside the live ones: its meter is still too
      status={{
        ...status,
        engines: {
          ...status.engines,
          fish: { state: 'benched', until: '2099-01-01T00:00:00Z' },
        },
      }}
      title='english'
    />,
  );

  expect(document.querySelectorAll('[data-engine]').length).toBeGreaterThan(3);
  expect(document.querySelector('[data-look=rest]')).not.toBeNull();
  expect(document.getAnimations()).toEqual([]);
});

test('an off-the-line row keeps ▶ in place when its preview plays', async () => {
  const config = live.config as Config;
  const status = live.status as Status;
  const chain = (playing?: { engine: 'speechify'; isPaused: boolean }) => (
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
      playing={playing}
      sample='a line to hear'
      sampleDefault='a line to hear'
      saved={config}
      status={status}
      title='english'
    />
  );
  const left = (name: RegExp) =>
    screen.getByRole('button', { name }).element().getBoundingClientRect().left;
  const screen = await render(chain());
  const atRest = left(PREVIEW_SPEECHIFY);

  await screen.rerender(chain({ engine: 'speechify', isPaused: false }));
  expect(left(PAUSE_SPEECHIFY)).toBe(atRest);
});

test("every card stays inside the page's 552 px column", async () => {
  // the narrowest window that keeps the wide rows: an off-the-line row's wave and words, the lead's three columns. the
  // page's column is 48 less
  await page.viewport(600, 900);
  const config = live.config as Config;
  const screen = await render(
    <div style={{ width: 552 }}>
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
        sample='a line to hear'
        sampleDefault='a line to hear'
        saved={config}
        status={live.status as Status}
        title='english'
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

/* Helpers */
const PREVIEW_SPEECHIFY = /^preview speechify/iu;
const PAUSE_SPEECHIFY = /^pause speechify/iu;
const noop = () => undefined;
