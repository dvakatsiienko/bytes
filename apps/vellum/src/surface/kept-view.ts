import { z } from 'zod';

import { inOurNames } from '../../wire/index.ts';
import type { Rect, Size } from '@/geometry';
import { isSeenBefore } from '@/nav';

/** Where he was on the screens as the page went, for this tab alone: a refresh gives it back, so nothing has to move into place. */
export const keepView = (kept: Omit<Kept, 'path'>) => {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ ...kept, path: location.pathname } satisfies Kept),
    );
  } catch {
    // no room: he is shown what the link shows
  }
};

/** once, and only for the same screens in a window of the same size */
export const takeView = (
  design: string,
  bounds: Rect,
  size: Size,
): Pick<Kept, 'isByHand' | 'view'> | undefined => {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const { data } = kept.safeParse(JSON.parse(inOurNames(text ?? 'null')));

    return isSeenBefore() &&
      data?.design === design &&
      data.path === location.pathname &&
      data.size.h === size.h &&
      data.size.w === size.w &&
      data.corner.x === bounds.x &&
      data.corner.y === bounds.y
      ? data
      : undefined;
  } catch {
    return undefined;
  }
};

const KEY = 'vellum-view';
const point = z.object({ x: z.number(), y: z.number() });
const kept = z.object({
  /** every screen stands from it */
  corner:   point,
  isByHand: z.boolean(),
  design:   z.string(),
  path:     z.string(),
  size:     z.object({ h: z.number(), w: z.number() }),
  view:     point.extend({ scale: z.number().positive() }),
});
type Kept = z.infer<typeof kept>;
