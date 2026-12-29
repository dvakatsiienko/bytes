import { useMemo } from 'react';
import type { PointerEvent } from 'react';

import { touchedBy } from '@/blueprint/group.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import { useStroke } from '@/blueprint/use-stroke.ts';
import type { Stroke } from '@/blueprint/use-stroke.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';

/** the frame he draws over empty room, and the parts it touches; with ⇧ they come to the ones he had */
export const useFrame = (given: Given) => {
  const { drawn, file, had, isComing, open, toCanvas } = given;
  const { begin, drop, letGo, move, stroke } = useStroke<'frame'>(toCanvas);
  const touchedIn = (one: Stroke<'frame'>) => {
    const rect = rectOf(one);
    if (!rect) return undefined;
    const ids = touchedBy(drawn, file, open, rect).filter(
      (id) => !isComing(id),
    );

    return one.isSticky ? [ ...new Set([ ...had, ...ids ]) ] : ids;
  };
  const ids = useMemo(
    () => stroke && touchedIn(stroke),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [ drawn, file, had, open, stroke ],
  );

  return {
    begin: (event: PointerEvent) => begin(event, 'frame', () => ({})),
    drop,
    /** what it would pick now; none while there is no frame */
    ids,
    /** false when he only pressed */
    letGo: (event: PointerEvent) => {
      const done = letGo(event);
      const picked = done && touchedIn(done);
      if (picked) given.onPicked(picked);

      return picked !== undefined;
    },
    move,
    rect: stroke && rectOf(stroke),
  };
};

const rectOf = ({ from, to }: Stroke<'frame'>): Rect | undefined =>
  to && {
    h: Math.abs(to.y - from.y),
    w: Math.abs(to.x - from.x),
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
  };

interface Given {
  drawn:    Drawn;
  file:     Parts;
  /** what was picked before it */
  had:      readonly string[];
  isComing: (id: string) => boolean;
  onPicked: (ids: readonly string[]) => void;
  open:     ReadonlySet<string>;
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined;
}
