import { createContext, useContext } from 'react';

import type { Waveform } from '@/api.ts';
import { WAVEFORM_DEFAULT } from '@/limits.ts';

// a voice drawn as its wave: still bars at a fixed pitch, their pattern the engine's own, clipped by the box. at rest
// nothing moves; while its preview plays, the heard part follows the read's own progress in `heardClass`'s colour,
// gliding between the daemon's answers, and holds where the read holds
export const Wave = (props: WaveProps) => {
  const picked = useContext(WaveformContext);
  const style = props.style ?? picked;
  const heights = heightsOf(props.seed, props.bars ?? 120);
  const barsJSX = (className: string) => {
    if (style === 'curve')
      return (
        <svg
          aria-hidden='true'
          className={`block size-full ${className}`}
          data-waveform={style}
          preserveAspectRatio='none'
          viewBox={`0 0 ${heights.length - 1} 100`}>
          <polyline
            fill='none'
            points={heights
              .map((height, index) => {
                return `${index},${50 - height * 48 * Math.sin((index * Math.PI) / 4)}`;
              })
              .join(' ')}
            stroke='currentColor'
            strokeWidth='1.5'
            vectorEffect='non-scaling-stroke'
          />
        </svg>
      );
    const look = LOOKS[style];
    const barListJSX = heights.map((height, index) => {
      return (
        <i
          className={`block shrink-0 ${look.bar}`}
          key={index}
          style={{ height: `${Math.round(look.shape(height) * 100)}%` }}
        />
      );
    });
    return (
      <span
        className={`flex h-full min-w-0 items-center overflow-hidden ${look.gap} ${className}`}
        data-waveform={style}>
        {barListJSX}
      </span>
    );
  };

  if (!props.play)
    return (
      <span aria-hidden='true' className='block h-full'>
        {barsJSX('')}
      </span>
    );
  const share = Math.min(1, Math.max(0, props.heard ?? 0));
  return (
    <span aria-hidden='true' className='relative block h-full'>
      {barsJSX('opacity-40')}
      <span
        className={`absolute inset-0 transition-[clip-path] duration-700 ease-linear motion-reduce:transition-none ${props.heardClass ?? ''}`}
        data-heard
        style={{ clipPath: `inset(0 ${100 - share * 100}% 0 0)` }}>
        {barsJSX('')}
      </span>
    </span>
  );
};

// the settings' waveform, which every wave on the page draws
export const WaveformContext = createContext<Waveform>(WAVEFORM_DEFAULT);

/* Styles */
// each style's bar, gap and height: the page's take on the pill's geometry (daemon/core/meter.swift)
const LOOKS: Record<
  Exclude<Waveform, 'curve'>,
  { bar: string; gap: string; shape: (height: number) => number }
> = {
  bars: {
    bar: 'w-0.5 rounded-full bg-current',
    gap: 'gap-[3px]',
    shape: (height) => height,
  },
  blocks: {
    bar: 'w-1 bg-current',
    gap: 'gap-[3px]',
    // fifths of the box, one the least
    shape: (height) => Math.max(0.2, Math.ceil(height * 5) / 5),
  },
  dots: {
    bar: 'w-0.5 bg-[radial-gradient(circle,currentColor_1px,transparent_1.2px)] bg-size-[2px_4px] bg-repeat-y bg-center',
    gap: 'gap-[3px]',
    shape: (height) => height,
  },
  thin: { bar: 'w-px bg-current', gap: 'gap-[2px]', shape: (height) => height },
  wide: {
    bar: 'w-1.5 rounded-sm bg-current',
    gap: 'gap-1',
    shape: (height) => height,
  },
};

/* Helpers */
// a speech-like line: a few phrases, each swelling and falling, with a jitter per bar; the same seed draws the same line
const heightsOf = (seed: string, count: number) => {
  const offset = [...seed].reduce(
    (sum, char, index) => sum + char.charCodeAt(0) * (index + 1),
    0,
  );
  // a hash of the bar's place, steady per seed: the fraction of a large sine
  const noise = (n: number) => {
    const x = Math.sin((n + offset) * 12.9898) * 43_758.5453;
    return x - Math.floor(x);
  };
  const phrase = 10 + Math.floor(noise(-1) * 14);
  return Array.from({ length: count }, (_, index) => {
    const swell = Math.sin((Math.PI * (index % phrase)) / phrase);
    return 0.18 + 0.82 * swell * (0.35 + 0.65 * noise(index));
  });
};

/* Types */
interface WaveProps {
  bars?: number;
  // how far the read is, 0 to 1, as the daemon's status says
  heard?: number;
  // the heard part's colour while it plays
  heardClass?: string;
  play?: 'playing' | 'paused';
  seed: string;
  // a style of its own, a preview tile's; else the settings'
  style?: Waveform;
}
