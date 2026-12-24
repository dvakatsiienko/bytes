'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

import { move } from '@/lib/move';

import { RecordedSet } from './RecordedSet';
import { Solid } from './Solid';
import { useTry } from './use-try';
import { TrackRecord } from '@/parts/TrackRecord';

/** the record stands still and its light goes with the needle, by `--record-open` */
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
        '--record-open': [
          readNow(record, '--record-open', last),
          `${ props.app }`,
        ],
      },
      { duration: 200, ease: 'easeOut' },
    );
    // one sweep: past the app's place and back to it
    if (light === 'sweep') {
      const past = props.app > last ? -SWEEP : SWEEP;
      void move(
        record,
        {
          '--record-lean': [
            readNow(record, '--record-lean', 0),
            `${ past }`,
            '0',
          ],
        },
        { duration: 200, ease: 'easeOut' },
      );
    }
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
  }, [ props.app, light ]);

  // the second try of the light: it leans to the pointer a little
  useEffect(() => {
    const record = recordRef.current;
    const glass = record?.parentElement;
    if (light !== 'follow' || !record || !glass) return;
    const wake = () => wakeRef.current?.();
    const leaving = new AbortController();
    const { signal } = leaving;
    const lean = async (to: number) => {
      const from = getComputedStyle(record).getPropertyValue('--record-lean');
      const going = move(
        record,
        { '--record-lean': [ from, to.toFixed(1) ] },
        { duration: 200, ease: 'easeOut', isKept: true },
      );
      wake();
      await going;
      // at rest the light is css's again, also when less motion let no move run
      if (signal.aborted || to === 0)
        record.style.removeProperty('--record-lean');
    };
    glass.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'touch') return;
        const { left, width } = glass.getBoundingClientRect();
        void lean((0.5 - (event.clientX - left) / width) * REACH);
      },
      { signal },
    );
    glass.addEventListener('pointerleave', () => void lean(0), {
      signal,
    });

    return () => {
      leaving.abort();
      record.style.removeProperty('--record-lean');
      wake();
    };
  }, [ light ]);

  return (
    <TrackRecord ref = { recordRef } app = { props.app } count = { props.count }>
      { look === 'solid' && <Solid wakeRef = { wakeRef } /> }
      { look === 'set' && <RecordedSet /> }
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

/** degrees the light goes past the open app */
const SWEEP = 24;
const REACH = 26;
const FADE = { duration: 180, ease: 'easeOut' } as const;

interface RecordProps {
  app:   number;
  count: number;
}
