import { Switch } from '@ui/kit/components/switch';
import { ToggleGroup, ToggleGroupItem } from '@ui/kit/components/toggle-group';
import { Check, RotateCw } from 'lucide-react';

import { Info } from '@/components/Info.tsx';
import { MsSetting, RangeBox } from '@/components/MsSetting.tsx';
import { Wave } from '@/components/Wave.tsx';

import { type Config, WAVEFORMS } from '@/api.ts';
import { LIMITS, waveformOf } from '@/limits.ts';

// the settings every read shares, in the header's popover: the cloud's first-audio budget, the pill's glide and flow,
// the infinite waveform, how every wave is drawn, and a restart of x-speak
export const PlaybackSettings = (props: PlaybackSettingsProps) => {
  const waveform = waveformOf(props.config);
  const tileListJSX = WAVEFORMS.map((style) => {
    return (
      <ToggleGroupItem
        key = { style }
        aria-label = { style }
        className = 'h-auto cursor-pointer flex-col items-stretch gap-1.5 rounded-lg border border-pill-line px-2.5 pt-2.5 pb-1.5 text-left text-xs font-medium text-muted-foreground hover:bg-white/5 data-pressed:border-pill-accent data-pressed:bg-transparent data-pressed:text-pill-ink data-pressed:ring-1 data-pressed:ring-pill-accent'
        value = { style }>
        <span className = 'block h-5 min-w-0 overflow-hidden text-pill-muted in-data-pressed:text-pill-accent'>
          <Wave bars = { 24 } seed = 'speak' style = { style } />
        </span>
        <span className = 'flex items-center justify-between'>
          { style }
          { style === waveform && (
            <Check aria-hidden = 'true' className = 'size-3' />
          ) }
        </span>
      </ToggleGroupItem>
    );
  });

  return (
    <section aria-label = 'playback' className = 'grid gap-2'>
      <div className = 'flex items-center gap-2 text-sm text-muted-foreground'>
        <span className = 'flex items-center gap-1 whitespace-nowrap'>
          first audio budget
          <Info
            isBelow
            text = 'how long a cloud voice gets to start in english before the next takes over; ukrainian and russian get 3 s. too many fallbacks → raise it. try 900'
          />
        </span>
        <span className = 'ml-auto flex items-center gap-2'>
          <RangeBox
            className = 'w-20'
            label = 'first audio budget in ms'
            limit = { LIMITS.firstAudioMs }
            step = { 50 }
            value = { props.config.firstAudioMs }
            was = { props.saved.firstAudioMs }
            onChange = { (value) =>
              props.onEdit((config) => ({ ...config, firstAudioMs: value }))
            }
          />{ ' ' }
          ms
        </span>
      </div>
      <MsSetting
        info = 'how smoothly a bar reaches its height. too sharp → raise it. try 30'
        label = 'pill glide'
        limit = { LIMITS.meterGlideMs }
        value = { props.config.meterGlideMs ?? LIMITS.meterGlideMs.default }
        was = { props.saved.meterGlideMs ?? LIMITS.meterGlideMs.default }
        onChange = { (value) =>
          props.onEdit((config) => ({ ...config, meterGlideMs: value }))
        }
      />
      <MsSetting
        info = 'how fast the wave travels outward. too fast → raise it first. try 70'
        label = 'pill flow'
        limit = { LIMITS.meterFlowMs }
        value = { props.config.meterFlowMs ?? LIMITS.meterFlowMs.default }
        was = { props.saved.meterFlowMs ?? LIMITS.meterFlowMs.default }
        onChange = { (value) =>
          props.onEdit((config) => ({ ...config, meterFlowMs: value }))
        }
      />
      { /* the kit's Switch is the control, its input rendered inside */ }
      { /* oxlint-disable-next-line jsx-a11y/label-has-associated-control */ }
      <label className = 'flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-muted-foreground select-none'>
        infinite waveform
        <Switch
          checked = { props.isWaveOn }
          className = 'ml-auto'
          onCheckedChange = { props.onWave }
        />
      </label>
      <div className = 'mt-1 grid w-[360px] gap-2 border-t border-pill-line pt-3'>
        <span className = 'text-sm text-muted-foreground'>
          <Info
            label = 'waveform'
            text = 'how the pill and every card draw a voice. saved with the rest'
          />
        </span>
        <ToggleGroup
          aria-label = 'waveform'
          className = 'grid w-full grid-cols-3 gap-2'
          value = { [ waveform ] }
          onValueChange = { (value) => {
            // pressing the picked tile again empties the group: the pick stays
            const picked = WAVEFORMS.find((style) => value.includes(style));
            if (picked)
              props.onEdit((config) => ({ ...config, waveform: picked }));
          } }>
          { tileListJSX }
        </ToggleGroup>
      </div>
      <div className = 'mt-1 border-t border-pill-line pt-3'>
        <button
          className = 'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-pill-line px-3 text-sm hover:bg-white/10'
          type = 'button'
          onClick = { props.onRestart }>
          <RotateCw aria-hidden = 'true' className = 'size-3.5' />
          restart x-speak
        </button>
      </div>
    </section>
  );
};

interface PlaybackSettingsProps {
  config:    Config;
  isWaveOn:  boolean;
  onEdit:    (change: (config: Config) => Config) => void;
  onRestart: () => void;
  onWave:    (isOn: boolean) => void;
  saved:     Config;
}
