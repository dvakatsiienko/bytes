import { useMemo } from 'react';
import type { PointerEvent } from 'react';

import { nextId } from '../../layout/index.ts';
import type { Highest } from '../../layout/index.ts';
import { endAt, NEAR_PX, placeAt } from '@/blueprint/draw-arrow.ts';
import type { NewArrow } from '@/blueprint/draw-arrow.ts';
import { freeSpot, shapeIn } from '@/blueprint/draw.ts';
import type { NewShape, Pen, ShapeTool } from '@/blueprint/draw.ts';
import { NONE, sectionAt } from '@/blueprint/hand.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import { useDrawArrow } from '@/blueprint/use-draw-arrow.ts';
import { useStroke } from '@/blueprint/use-stroke.ts';
import type { Stroke } from '@/blueprint/use-stroke.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';
import type { Tool } from '@/keys';
import { isArrowTool } from '@/keys';

/** his pen: what he draws with the tool that is on, by mouse or by keys */
export const useDraw = (given: Given) => {
  const { drawn, file, highest, open, tool } = given;
  const { stroke, ...pen } = useStroke(given.toCanvas);
  const arrow = useDrawArrow({ ...given, stroke });
  const shapeOf = (
    kind: ShapeTool,
    from: Point,
    { isEven, section, to }: Pick<Pen, 'isEven' | 'section' | 'to'> = {},
  ) => {
    const id = nextId(new Map(file), kind, highest);
    const shape = shapeIn(drawn, file, open, { from, id, isEven, section, to });

    return shape && { ...shape, kind };
  };
  /** it goes with the section he began it in */
  const isThere = (one: Stroke) =>
    one.in === undefined || drawn.rects.has(one.in);
  const ofStroke = ({ corner, from, in: into, isSticky, kind, to }: Stroke) => {
    const now = into === undefined ? undefined : drawn.rects.get(into);
    const at =
      now && corner
        ? { x: from.x + now.x - corner.x, y: from.y + now.y - corner.y }
        : from;

    return isArrowTool(kind)
      ? undefined
      : shapeOf(kind, at, { isEven: isSticky, section: into ?? null, to });
  };
  const shape = useMemo(
    () => (stroke?.to && isThere(stroke) ? ofStroke(stroke) : undefined),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [ drawn, file, highest, open, stroke ],
  );
  const make = (made: ReturnType<typeof shapeOf>) => {
    if (!made) return;
    if (made.closed === undefined) given.onDrawn(made);
    else given.onClosed(made.closed);
  };

  return {
    ...pen,
    arrow: arrow.shown,
    begin: (event: PointerEvent) =>
      tool &&
      pen.begin(event, tool, (at, px) => {
        const section = sectionAt(drawn, NONE, at);
        const part = isArrowTool(tool)
          ? endAt(drawn, at, NEAR_PX * px)
          : undefined;

        return {
          corner: section === undefined ? undefined : drawn.rects.get(section),
          in:     section,
          part,
          begun:
            part === undefined
              ? undefined
              : placeAt(drawn, part, at, NEAR_PX * px, event.shiftKey),
        };
      }),
    isDrawing: stroke !== undefined,
    /** his press meant something else than to draw */
    leave:     () => {
      pen.drop();
      arrow.forget();
    },
    letGo: (event: PointerEvent) => {
      const done = pen.letGo(event);
      if (done && isArrowTool(done.kind)) arrow.letGo(done);
      else if (done && isThere(done)) make(ofStroke(done));
    },
    /** with no mouse: a shape in the middle of what he sees, an arrow by the part he picked */
    place: (sight: Rect) => {
      if (isArrowTool(tool)) arrow.take();
      else if (tool)
        make(
          shapeOf(
            tool,
            freeSpot(
              drawn,
              nextId(new Map(file), tool, highest),
              sight,
              given.lit,
            ),
          ),
        );
    },
    shape,
  };
};

interface Given {
  drawn:    Drawn;
  file:     Parts;
  /** the numbers that were given before */
  highest:  Highest;
  /** what is shown as picked */
  lit:      string | undefined;
  onArrow:  (ends: NewArrow, isByKey: boolean) => void;
  /** he began on a closed level, which takes nothing */
  onClosed: (level: string) => void;
  onDrawn:  (shape: NewShape) => void;
  /** why there is no arrow */
  onNone:   (why: string) => void;
  open:     ReadonlySet<string>;
  tool:     Tool | undefined;
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined;
}
