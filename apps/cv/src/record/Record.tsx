'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

import { move } from '@/lib/move';

import { Solid } from './Solid';
import { useTry } from './use-try';
import { TrackRecord } from '@/parts/TrackRecord';

/** the record stands still and its light goes with the needle: a step of the ruler turns it by `TURN` */
export const Record = (props: RecordProps) => {
  const { light, look } = useTry();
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
        '--open': [ `${ last }`, `${ props.app }` ],
        '--turn': [ `${ last * TURN }deg`, `${ props.app * TURN }deg` ],
      },
      { duration: 200, ease: 'easeOut' },
    );
    const tracks = record.querySelectorAll('.part-record-track');
    void move(tracks[ props.app ], { opacity: [ 0, 1 ] }, FADE);
    void move(tracks[ last ], { opacity: [ 1, 0 ] }, FADE);
    wakeRef.current?.();
  }, [ props.app ]);

  // the second try of the light: it leans to the pointer a little
  useEffect(() => {
    const record = recordRef.current;
    const glass = record?.parentElement;
    if (light !== 'follow' || !record || !glass) return;
    const lean = (to: number) => {
      const from = getComputedStyle(record).getPropertyValue('--lean');
      void move(
        record,
        { '--lean': [ from, `${ to.toFixed(1) }deg` ] },
        { duration: 200, ease: 'easeOut', isKept: true },
      );
      wakeRef.current?.();
    };
    const leaving = new AbortController();
    const { signal } = leaving;
    glass.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'touch') return;
        const { left, width } = glass.getBoundingClientRect();
        lean((0.5 - (event.clientX - left) / width) * REACH);
      },
      { signal },
    );
    glass.addEventListener('pointerleave', () => lean(0), { signal });

    return () => {
      leaving.abort();
      lean(0);
    };
  }, [ light ]);

  return (
    <TrackRecord ref = { recordRef } app = { props.app } count = { props.count }>
      { look === 'solid' && <Solid wakeRef = { wakeRef } /> }
    </TrackRecord>
  );
};

export const TURN = -8;
const REACH = 26;
const FADE = { duration: 180, ease: 'easeOut' } as const;

interface RecordProps {
  app:   number;
  count: number;
}
