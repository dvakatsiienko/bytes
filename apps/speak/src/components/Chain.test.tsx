import { afterEach, expect, test, vi } from 'vitest';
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

/* Helpers */
const PREVIEW_SPEECHIFY = /^preview speechify/iu;
const PAUSE_SPEECHIFY = /^pause speechify/iu;
const noop = () => undefined;
