import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { PlaybackSettings } from '@/components/PlaybackSettings.tsx';

import type { Config } from '@/api.ts';

test('a waveform tile picks how every wave is drawn', async () => {
  const onEdit = vi.fn();
  const screen = await renderSettings(onEdit);
  await screen.getByRole('button', { name: 'dots' }).click();

  expect(onEdit.mock.lastCall?.[ 0 ](CONFIG).waveform).toBe('dots');
});

test('pressing the picked tile again keeps the pick', async () => {
  const onEdit = vi.fn();
  const screen = await renderSettings(onEdit);
  await screen.getByRole('button', { name: 'thin' }).click();

  expect(onEdit).not.toHaveBeenCalled();
});

const CONFIG: Config = { chain: {}, engines: {}, firstAudioMs: 900 };

const renderSettings = (onEdit: () => void) =>
  render(
    <PlaybackSettings
      config = { CONFIG }
      isWaveOn = { false }
      saved = { CONFIG }
      onEdit = { onEdit }
      onRestart = { vi.fn() }
      onWave = { vi.fn() }
    />,
  );
