import { Switch } from '@ui/kit/components/switch';

import { Info } from '@/components/Info.tsx';
import { MsSetting, RangeBox } from '@/components/MsSetting.tsx';

import type { Config } from '@/api.ts';
import { LIMITS } from '@/limits.ts';

// the settings every read shares, in the header's popover: the cloud's first-audio budget, the pill's glide and flow,
// the infinite waveform
export const PlaybackSettings = (props: PlaybackSettingsProps) => {
  return (
    <section aria-label='playback' className='grid gap-2'>
      <div className='flex items-center gap-2 text-sm text-muted-foreground'>
        <span className='flex items-center gap-1 whitespace-nowrap'>
          first audio budget
          <Info
            below
            text='how long a cloud voice gets to start before the next takes over. too many fallbacks → raise it. try 900'
          />
        </span>
        <RangeBox
          className='w-20'
          label='first audio budget in ms'
          limit={LIMITS.firstAudioMs}
          onChange={(value) =>
            props.onEdit((config) => ({ ...config, firstAudioMs: value }))
          }
          step={50}
          value={props.config.firstAudioMs}
          was={props.saved.firstAudioMs}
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
        was={props.saved.meterGlideMs ?? LIMITS.meterGlideMs.default}
      />
      <MsSetting
        info='how fast the wave travels outward. too fast → raise it first. try 70'
        label='pill flow'
        limit={LIMITS.meterFlowMs}
        onChange={(value) =>
          props.onEdit((config) => ({ ...config, meterFlowMs: value }))
        }
        value={props.config.meterFlowMs ?? LIMITS.meterFlowMs.default}
        was={props.saved.meterFlowMs ?? LIMITS.meterFlowMs.default}
      />
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch is the control, its input rendered inside */}
      <label className='flex min-h-8 cursor-pointer select-none items-center gap-2.5 text-sm text-muted-foreground'>
        <Switch checked={props.isWaveOn} onCheckedChange={props.onWave} />
        infinite waveform
      </label>
    </section>
  );
};

/* Types */
interface PlaybackSettingsProps {
  config: Config;
  isWaveOn: boolean;
  onEdit: (change: (config: Config) => Config) => void;
  onWave: (isOn: boolean) => void;
  saved: Config;
}
