// a voice drawn as its wave: still bars at a fixed pitch, their pattern the engine's own, clipped by the box. nothing
// moves at rest
export const Wave = (props: WaveProps) => {
  const barListJSX = heightsOf(props.seed, props.bars ?? 120).map(
    (height, index) => {
      return (
        <i
          className='block w-0.5 shrink-0 rounded-full bg-current'
          key={index}
          style={{ height: `${Math.round(height * 100)}%` }}
        />
      );
    },
  );

  return (
    <span
      aria-hidden='true'
      className={`flex h-full min-w-0 items-center gap-[3px] overflow-hidden ${props.className ?? ''}`}>
      {barListJSX}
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
  className?: string;
  seed: string;
}
