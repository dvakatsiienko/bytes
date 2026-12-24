'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

import { move } from '@/lib/move';

import { Solid } from './Solid';
import { TrackRecord } from '@/parts/TrackRecord';

/** the record stands still. its light goes with the needle, by `--record-open`, and leans to the pointer, by `--record-lean` */
export const Record = (props: RecordProps) => {
  const recordRef = useRef<HTMLDivElement>(null);
  const appRef = useRef(props.app);
  const wakeRef = useRef<() => void>(null);

  useLayoutEffect(() => {
    const record = recordRef.current;
    const last = appRef.current;
    appRef.current = props.app;
    if (!record || last === props.app) return;
    void move(
      record,
      {
        '--record-open': [
          readNow(record, '--record-open', last),
          `${ props.app }`,
        ],
      },
      { duration: 200, ease: 'easeOut' },
    );
    const tracks = record.querySelectorAll('.part-record-track');
    void move(
      tracks[ props.app ],
      { opacity: [ readNow(tracks[ props.app ], 'opacity', 0), 1 ] },
      FADE,
    );
    void move(
      tracks[ last ],
      { opacity: [ readNow(tracks[ last ], 'opacity', 1), 0 ] },
      FADE,
    );
    wakeRef.current?.();
  }, [ props.app ]);

  // the light leans to the pointer in the very next frame: any easing on the way is seen as a delay
  useEffect(() => {
    const record = recordRef.current;
    const glass = record?.parentElement;
    if (!record || !glass) return;
    const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const handleMove = ({ clientX, pointerType }: PointerEvent) => {
      if (pointerType === 'touch' || lessMotion.matches) return;
      const { left, width } = glass.getBoundingClientRect();
      const lean = (0.5 - (clientX - left) / width) * REACH;
      record.style.setProperty('--record-lean', lean.toFixed(1));
      wakeRef.current?.();
    };
    glass.addEventListener('pointermove', handleMove);

    return () => glass.removeEventListener('pointermove', handleMove);
  }, []);

  return (
    <TrackRecord ref = { recordRef } app = { props.app } count = { props.count }>
      <Solid wakeRef = { wakeRef } />
    </TrackRecord>
  );
};

/** what is in a move goes on from where it is; what rests starts at `rest`, since css has it at its new place already */
const readNow = (part: Element | undefined, name: string, rest: number) => {
  const isMoving = part?.getAnimations().some(({ effect }) => {
    return (
      effect instanceof KeyframeEffect &&
      effect.getKeyframes().some((frame) => name in frame)
    );
  });

  return part && isMoving
    ? getComputedStyle(part).getPropertyValue(name)
    : `${ rest }`;
};

/** degrees the light leans from one side of the glass to the other */
const REACH = 26;
const FADE = { duration: 180, ease: 'easeOut' } as const;

interface RecordProps {
  app:   number;
  count: number;
}
