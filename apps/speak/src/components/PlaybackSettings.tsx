import { Info } from '@/components/Info.tsx';
import { MsBox, MsSetting } from '@/components/MsSetting.tsx';

import type { Config } from '@/api.ts';
import { LIMITS } from '@/limits.ts';

// the settings every read shares: the cloud's first-audio budget, the pill's glide and flow, the infinite waveform
export const PlaybackSettings = (props: PlaybackSettingsProps) => {
  return (
    <div className='mx-auto max-w-[1280px] px-4 pt-4'>
      <section
        aria-label='playback'
        className='flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[22px] border border-border bg-card px-5 py-3'>
        <div className='flex items-center gap-2 text-sm text-muted-foreground'>
          <span className='flex items-center gap-1 whitespace-nowrap'>
            first audio budget
            <Info
              below
              text='how long a cloud voice gets to start before the next takes over. too many fallbacks → raise it. try 900'
            />
          </span>
          <MsBox
            className='w-20'
            label='first audio budget in ms'
            limit={LIMITS.firstAudioMs}
            onChange={(value) =>
              props.onEdit((config) => ({ ...config, firstAudioMs: value }))
            }
            step={50}
            value={props.config.firstAudioMs}
          />{' '}
          ms
        </div>
        <MsSetting
          info='how smoothly a bar reaches its height. too sharp → raise it. try 30'
          label='pill glide'
          limit={LIMITS.meterGlideMs}
          onChange={(value) =>
            props.onEdit((config) => ({ ...config, meterGlideMs: value }))
          }
          value={props.config.meterGlideMs ?? LIMITS.meterGlideMs.default}
        />
        <MsSetting
          info='how fast the wave travels outward. too fast → raise it first. try 70'
          label='pill flow'
          limit={LIMITS.meterFlowMs}
          onChange={(value) =>
            props.onEdit((config) => ({ ...config, meterFlowMs: value }))
          }
          value={props.config.meterFlowMs ?? LIMITS.meterFlowMs.default}
        />
        <label className='flex min-h-8 cursor-pointer select-none items-center gap-2.5 text-sm text-muted-foreground'>
          <input
            aria-checked={props.isWaveOn}
            checked={props.isWaveOn}
            className='size-4'
            onChange={(event) => props.onWave(event.target.checked)}
            role='switch'
            type='checkbox'
          />
          infinite waveform
        </label>
      </section>
    </div>
  );
};

/* Types */
interface PlaybackSettingsProps {
  config: Config;
  isWaveOn: boolean;
  onEdit: (change: (config: Config) => Config) => void;
  onWave: (isOn: boolean) => void;
}
