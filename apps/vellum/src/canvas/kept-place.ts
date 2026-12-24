import { z } from 'zod';

import type { Looking } from '@/canvas/view.ts';
import type { View } from '@/geometry';
import { isSeenBefore } from '@/nav';

/** Where he was in a drawing as its page went, for this tab alone: a new build that loads itself gives it back. The whole is framed anew. */
export const keepPlace = (
  canvas: string,
  { scene, shown }: Looking,
  view: View,
) => {
  try {
    if (shown === 'place' || shown === 'part')
      sessionStorage.setItem(
        KEY,
        JSON.stringify({
          canvas,
          drawing: scene.drawing,
          path:    location.pathname,
          shown,
          view,
        } satisfies Kept),
      );
    else sessionStorage.removeItem(KEY);
  } catch {
    // no room: he is shown what a link shows
  }
};

/** once: whatever he opens later is looked at anew */
export const takePlace = (
  canvas: string,
  drawing: number,
): Pick<Kept, 'shown' | 'view'> | undefined => {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const { data } = kept.safeParse(JSON.parse(text ?? 'null'));

    return isSeenBefore() &&
      data?.canvas === canvas &&
      data.drawing === drawing &&
      data.path === location.pathname
      ? data
      : undefined;
  } catch {
    return undefined;
  }
};

const KEY = 'vellum-place';
const kept = z.object({
  canvas:  z.string(),
  drawing: z.number(),
  path:    z.string(),
  shown:   z.enum([ 'part', 'place' ]),
  view:    z.object({
    scale: z.number().positive(),
    x:     z.number(),
    y:     z.number(),
  }),
});
type Kept = z.infer<typeof kept>;
