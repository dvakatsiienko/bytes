import { useMemo, useState } from 'react';

import type { Route } from '../../layout/index.ts';
import { isLoose } from '../../wire/index.ts';
import {
  endsOfDrag,
  inFile,
  isEnd,
  NEAR_PX,
  NO_ARROW,
  placeAt,
  pointIn,
  wayOf,
  whyNone,
} from '@/blueprint/draw-arrow.ts';
import type { NewArrow } from '@/blueprint/draw-arrow.ts';
import type { Point } from '@/blueprint/place.ts';
import { beganAt } from '@/blueprint/use-stroke.ts';
import type { Stroke } from '@/blueprint/use-stroke.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Tool } from '@/keys';
import { isArrowTool } from '@/keys';

/** an arrow from part to part: by a drag, by a press on each, or by Enter on each he walks to; one he had picked is where it begins by keys */
export const useDrawArrow = (given: Given) => {
  const { drawn, lit, stroke, tool } = given;
  const isOn = isArrowTool(tool);
  const isLine = (stroke?.kind ?? tool) === 'line';
  const picked = isEnd(drawn, lit) ? lit : undefined;
  const [ wasOn, setWasOn ] = useState(false);
  const [ begun, setBegun ] = useState<Begun>();
  if (isOn !== wasOn) {
    setWasOn(isOn);
    setBegun(isOn && picked ? { id: picked, isPick: true, lit } : undefined);
  }
  // it may be gone since, or away in a level
  const start = begun && isEnd(drawn, begun.id) ? begun : undefined;

  const sayNone = (why: keyof typeof NO_ARROW) =>
    given.onNone(
      why === 'start'
        ? `no ${ isLine ? 'line' : 'arrow' }: ${ NO_ARROW.start }`
        : NO_ARROW[ why ],
    );
  const make = (
    from: string | undefined,
    to: string | undefined,
    places: Pick<NewArrow, 'fromAt' | 'toAt'> = {},
    isByKey = false,
  ) => {
    const why = whyNone(from, to);
    if (why) sayNone(why);
    else if (from !== undefined && to !== undefined) {
      // the next one begins anew
      setBegun(undefined);
      given.onArrow(
        { from, to, ...(isLine && { line: 'plain' }), ...places },
        isByKey,
      );
    }
  };
  const shown = useMemo((): DrawnArrow | undefined => {
    if (isArrowTool(stroke?.kind) && stroke?.to) {
      const joins = joinedBy(drawn, stroke);
      if (!joins) return undefined;
      // back over its own part there is no way to show
      if (joins === 'own')
        return { ends: stroke.part ? [ stroke.part ] : [], isLine };
      const { from, to } = joins;
      const places = placesOf(drawn, stroke, joins);

      return {
        isLine,
        ends:   [ from, to ].filter((end) => !isLoose(end)),
        points: [
          [ from, places.fromAt ] as const,
          [ to, places.toAt ] as const,
        ].flatMap(([ id, place ]) => (place && pointIn(drawn, id, place)) || []),
        way: wayOf(drawn, { from, to, ...places }),
      };
    }
    if (!isOn || !start) return undefined;
    // he walked on since
    const to = lit === start.lit ? undefined : picked;

    return to === undefined || whyNone(start.id, to)
      ? { ends: [ start.id ], isLine }
      : {
          isLine,
          ends: [ start.id, to ],
          way:  wayOf(drawn, { from: start.id, to }),
        };
  }, [ drawn, isLine, isOn, lit, picked, start, stroke ]);

  return {
    /** the part he pressed first begins none */
    forget: () => setBegun(undefined),
    letGo:  (stroke: Stroke) => {
      const { part, to } = stroke;
      const one = isEnd(drawn, part) ? part : undefined;
      if (to) {
        const joins = joinedBy(drawn, stroke);
        // what he began on is gone
        if (!joins) return sayNone('start');
        if (joins === 'own')
          return part === undefined ? undefined : sayNone('own');

        return make(
          inFile(drawn, joins.from),
          inFile(drawn, joins.to),
          placesOf(drawn, stroke, joins),
        );
      }
      // a press alone: the second one ends it
      if (start && !start.isPick) return make(start.id, one);
      if (one === undefined) return sayNone('start');
      setBegun({ id: one, isPick: false, lit });
    },
    shown,
    /** Enter on the part he picked */
    take: () => {
      if (start) return make(start.id, picked, {}, true);
      if (picked === undefined) return sayNone('start');
      setBegun({ id: picked, isPick: false, lit });
    },
  };
};

/** none once the part, or the section, that he began on is gone; `own` when it leads back to the part it left */
const joinedBy = (drawn: Drawn, stroke: Stroke) => {
  const { in: section, part, px, to } = stroke;
  if (!to || (part !== undefined && !isEnd(drawn, part))) return undefined;
  if (section !== undefined && !drawn.rects.has(section)) return undefined;

  return (
    endsOfDrag(drawn, part, {
      from:  beganAt(drawn, stroke),
      slack: NEAR_PX * px,
      to,
    }) ?? 'own'
  );
};

/** an end has a place only where the drag began or is near an outline, or with ⇧ */
const placesOf = (
  drawn: Drawn,
  { begun, isSticky, px, to }: Stroke,
  { from, to: other }: Pick<NewArrow, 'from' | 'to'>,
): Pick<NewArrow, 'fromAt' | 'toAt'> => {
  const toAt =
    to === undefined || isLoose(other)
      ? undefined
      : placeAt(drawn, other, to, NEAR_PX * px, isSticky);

  return {
    ...(!isLoose(from) && begun ? { fromAt: begun } : {}),
    ...(toAt ? { toAt } : {}),
  };
};

/** the parts it joins, and its way: none before there is one */
export interface DrawnArrow {
  ends:    readonly string[];
  /** it has no head */
  isLine?: boolean;
  /** where on them it ends, when his mouse says so */
  points?: readonly Point[] | undefined;
  way?:    Route | undefined;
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
  onArrow: (ends: NewArrow, isByKey: boolean) => void;
  onNone:  (why: string) => void;
  stroke:  Stroke | undefined;
  tool:    Tool | undefined;
}
