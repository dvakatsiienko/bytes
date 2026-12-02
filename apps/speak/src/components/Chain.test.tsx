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

/* Helpers */
const noop = () => undefined;
