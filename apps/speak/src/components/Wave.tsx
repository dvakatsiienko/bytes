import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import type { Waveform } from '@/api.ts';

// a voice drawn as its wave: still bars at a fixed pitch, their pattern the engine's own, clipped by the box. at rest
// nothing moves; while its preview plays, the heard part follows the read's own progress in `heardClass`'s colour,
// gliding between the daemon's answers, and holds where the read holds
export const Wave = (props: WaveProps) => {
  const picked = useContext(WaveformContext);
  const style = props.style ?? picked;
  const box = useRef<HTMLSpanElement>(null);
  const [ width, setWidth ] = useState(0);
  // before the first paint, so the wave never shows short for a frame
  useLayoutEffect(() => {
    const node = box.current;
    if (!node || props.bars !== undefined) return;
    setWidth(node.getBoundingClientRect().width);
    const observer = new ResizeObserver(([ entry ]) =>
      setWidth(entry?.contentRect.width ?? 0),
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, [ props.bars ]);
  // enough bars to fill the box at the style's pitch, so the wave runs to its end and the heard part follows it
  const heights = heightsOf(
    props.seed,
    props.bars ?? (width ? Math.ceil(width / PITCH[ style ]) + 1 : DEFAULT_BARS),
  );
  const barsJSX = (className: string) => {
    if (style === 'curve')
      return (
        <svg
          aria-hidden = 'true'
          className = { `block size-full ${ className }` }
          data-waveform = { style }
          preserveAspectRatio = 'none'
          viewBox = { `0 0 ${ heights.length - 1 } 100` }>
          <polyline
            fill = 'none'
            stroke = 'currentColor'
            strokeWidth = '1.5'
            vectorEffect = 'non-scaling-stroke'
            points = { heights
              .map((height, index) => {
                return `${ index },${ 50 - height * 48 * Math.sin((index * Math.PI) / 4) }`;
              })
              .join(' ') }
          />
        </svg>
      );
    const look = LOOKS[ style ];
    const barListJSX = heights.map((height, index) => {
      return (
        <i
          key = { index }
          className = { `block shrink-0 ${ look.bar }` }
          style = {{ height: `${ Math.round(look.shape(height) * 100) }%` }}
        />
      );
    });

    return (
      <span
        className = { `flex h-full min-w-0 items-center overflow-hidden ${ look.gap } ${ className }` }
        data-waveform = { style }>
        { barListJSX }
      </span>
    );
  };

  const share = Math.min(1, Math.max(0, props.heard ?? 0));

  // one box for both states, so the measure follows it from rest to play and back
  return (
    <span ref = { box } aria-hidden = 'true' className = 'relative block h-full'>
      { barsJSX(props.play ? 'opacity-40' : '') }
      { props.play && (
        <span
          data-heard
          className = { `absolute inset-0 transition-[clip-path] duration-700 ease-linear motion-reduce:transition-none ${ props.heardClass ?? '' }` }
          style = {{ clipPath: `inset(0 ${ 100 - share * 100 }% 0 0)` }}>
          { barsJSX('') }
        </span>
      ) }
    </span>
  );
};

// the settings' waveform, which every wave on the page draws
export const WaveformContext = createContext<Waveform>('thin');

// each style's bar, gap and height: the page's take on the pill's geometry (daemon/core/meter.swift)
const LOOKS: Record<
  Exclude<Waveform, 'curve'>,
  { bar: string; gap: string; shape: (height: number) => number }
> = {
  bars: {
    bar:   'w-0.5 rounded-full bg-current',
    gap:   'gap-[3px]',
    shape: (height) => height,
  },
  blocks: {
    bar:   'w-1 bg-current',
    gap:   'gap-[3px]',
    // fifths of the box, one the least
    shape: (height) => Math.max(0.2, Math.ceil(height * 5) / 5),
  },
  dots: {
    bar:   'w-0.5 bg-[radial-gradient(circle,currentColor_1px,transparent_1.2px)] bg-size-[2px_4px] bg-repeat-y bg-center',
    gap:   'gap-[3px]',
    shape: (height) => height,
  },
  thin: { bar: 'w-px bg-current', gap: 'gap-[2px]', shape: (height) => height },
  wide: {
    bar:   'w-1.5 rounded-sm bg-current',
    gap:   'gap-1',
    shape: (height) => height,
  },
};

// a bar and its gap, in px: the box's width over this is how many bars fill it
const PITCH: Record<Waveform, number> = {
  bars:   5,
  blocks: 7,
  curve:  3,
  dots:   5,
  thin:   3,
  wide:   10,
};

// before the box is measured
const DEFAULT_BARS = 120;

// a speech-like line: a few phrases, each swelling and falling, with a jitter per bar; the same seed draws the same line
const heightsOf = (seed: string, count: number) => {
  const offset = [ ...seed ].reduce(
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

interface WaveProps {
  bars?:       number;
  // how far the read is, 0 to 1, as the daemon's status says
  heard?:      number | undefined;
  // the heard part's colour while it plays
  heardClass?: string;
  play?:       'playing' | 'paused' | undefined;
  seed:        string;
  // a style of its own, a preview tile's; else the settings'
  style?:      Waveform;
}
