import { motion } from 'motion/react';
import { cva } from 'cva';

import type { TaskState } from '../data';

export const SessionRail = (props: SessionRailProps) => {
  const doneCount = props.ticks.filter((tick) => {
    return tick === 'done';
  }).length;
  const percent = Math.round((doneCount / props.ticks.length) * 100);

  const tickListJSX = props.ticks.map((state, index) => {
    return (
      <motion.span
        // ticks are a positional sequence
        // oxlint-disable-next-line react/no-array-index-key
        key = { index }
        animate = {{ opacity: 1, scaleY: 1 }}
        className = { tickCva({ state }) }
        initial = {{ opacity: 0, scaleY: 0.3 }}
        transition = {{ delay: 0.25 + index * 0.02, duration: 0.25 }}
      />
    );
  });

  return (
    <section aria-label = 'session progress'>
      <div className = 'flex items-end justify-between gap-6'>
        <div>
          <p className = 'font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase'>
            started { props.startedAt } · { props.label }
          </p>
          <p className = 'font-display text-5xl font-semibold tracking-tight tabular-nums'>
            { doneCount }
            <span className = 'text-mist'>/{ props.ticks.length }</span>
          </p>
        </div>
        <p className = 'font-mono text-3xl text-cobalt tabular-nums'>
          { percent }%
        </p>
      </div>

      <div className = 'mt-5 flex h-9 items-stretch gap-[3px]'>{ tickListJSX }</div>

      <div className = 'mt-3 flex gap-5 font-mono text-[0.65rem] tracking-[0.15em] text-muted-foreground uppercase'>
        <span className = 'text-cobalt'>■ done</span>
        <span className = 'text-amber'>■ in flight</span>
        <span className = 'text-mist'>□ queued</span>
      </div>
    </section>
  );
};

const tickCva = cva({
  base:     'flex-1 origin-bottom rounded-[2px]',
  variants: {
    state: {
      done:        'bg-cobalt',
      'in-flight': 'bg-amber',
      queued:      'border border-mist/50 bg-mist/15',
    },
  },
});

interface SessionRailProps {
  label:     string;
  startedAt: string;
  ticks:     readonly TaskState[];
}
