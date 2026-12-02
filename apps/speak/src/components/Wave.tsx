// a voice drawn as its wave: still bars at a fixed pitch, their pattern the engine's own, clipped by the box. at rest
// nothing moves; while its preview plays, the heard part follows the read's own progress in `heardClass`'s colour,
// gliding between the daemon's answers, and holds where the read holds
export const Wave = (props: WaveProps) => {
  const heights = heightsOf(props.seed, props.bars ?? 120);
  const barsJSX = (className: string) => {
    const barListJSX = heights.map((height, index) => {
      return (
        <i
          className='block w-0.5 shrink-0 rounded-full bg-current'
          key={index}
          style={{ height: `${Math.round(height * 100)}%` }}
        />
      );
    });
    return (
      <span
        className={`flex h-full min-w-0 items-center gap-[3px] overflow-hidden ${className}`}>
        {barListJSX}
      </span>
    );
  };

  if (!props.play) return <span aria-hidden='true'>{barsJSX('')}</span>;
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
}
