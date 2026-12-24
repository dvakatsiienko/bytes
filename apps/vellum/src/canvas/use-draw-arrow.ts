import { useMemo, useState } from 'react';

import type { Route } from '../../layout/index.ts';
import type { Arrow } from '../../wire/index.ts';
import { endAt, isEnd, NO_ARROW, wayTo, whyNone } from '@/canvas/draw-arrow.ts';
import type { Stroke } from '@/canvas/use-stroke.ts';
import type { Drawn } from '@/canvas/view.ts';
import type { Tool } from '@/keys';

/** an arrow from part to part: by a drag, by a press on each, or by Enter on each he walks to; one he had picked is where it begins by keys */
export const useDrawArrow = (given: Given) => {
  const { drawn, lit, stroke, tool } = given;
  const isOn = tool === 'arrow';
  const picked = isEnd(drawn, lit) ? lit : undefined;
  const [ wasOn, setWasOn ] = useState(false);
  const [ begun, setBegun ] = useState<Begun>();
  if (isOn !== wasOn) {
    setWasOn(isOn);
    setBegun(isOn && picked ? { id: picked, isPick: true, lit } : undefined);
  }
  // it may be gone since, or away in a level
  const start = begun && isEnd(drawn, begun.id) ? begun : undefined;

  const make = (from: string | undefined, to: string | undefined) => {
    const why = whyNone(from, to);
    if (why) given.onNone(NO_ARROW[ why ]);
    else if (from !== undefined && to !== undefined)
      given.onArrow({ from, to });
  };
  const shown = useMemo((): DrawnArrow | undefined => {
    if (stroke?.kind === 'arrow' && stroke.to) {
      const from = endAt(drawn, stroke.from, NEAR_PX * stroke.px);
      if (from === undefined) return undefined;
      const to = endAt(drawn, stroke.to, NEAR_PX * stroke.px, from);

      return whyNone(from, to)
        ? { ends: [ from ], way: wayTo(drawn, from, stroke.to) }
        : { ends: [ from, to as string ], way: wayTo(drawn, from, to as string) };
    }
    if (!isOn || !start) return undefined;
    // he walked on since
    const to = lit === start.lit ? undefined : picked;

    return to === undefined || whyNone(start.id, to)
      ? { ends: [ start.id ] }
      : { ends: [ start.id, to ], way: wayTo(drawn, start.id, to) };
  }, [ drawn, isOn, lit, picked, start, stroke ]);

  return {
    letGo: ({ from, px, to }: Stroke) => {
      const one = endAt(drawn, from, NEAR_PX * px);
      if (to) return make(one, endAt(drawn, to, NEAR_PX * px, one));
      // a press alone: the second one ends it
      if (start && !start.isPick) return make(start.id, one);
      if (one === undefined) return given.onNone(NO_ARROW.start);
      setBegun({ id: one, isPick: false, lit });
    },
    shown,
    /** Enter on the part he picked */
    take: () => {
      if (start) return make(start.id, picked);
      if (picked === undefined) return given.onNone(NO_ARROW.start);
      setBegun({ id: picked, isPick: false, lit });
    },
  };
};
/** he need not hit the very edge of a part */
const NEAR_PX = 8;

export type NewArrow = Pick<Arrow, 'from' | 'to'>;
/** the parts it joins, and its way: none before there is one */
export interface DrawnArrow {
  ends: readonly string[];
  way?: Route | undefined;
}

interface Begun {
  id:     string;
  /** it was picked before he took the tool: a mouse begins where it presses */
  isPick: boolean;
  /** what was picked then */
  lit:    string | undefined;
}

interface Given {
  drawn:   Drawn;
  lit:     string | undefined;
  onArrow: (ends: NewArrow) => void;
  onNone:  (why: string) => void;
  stroke:  Stroke | undefined;
  tool:    Tool | undefined;
}
