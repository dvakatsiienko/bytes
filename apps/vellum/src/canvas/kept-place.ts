import { z } from 'zod';

import { inOurNames } from '../../wire/index.ts';
import type { Looking } from '@/canvas/view.ts';
import type { View } from '@/geometry';
import { isSeenBefore } from '@/nav';

/** Where he was in a drawing as its page went, for this tab alone: a new build that loads itself gives it back. */
export const keepPlace = (
  canvas: string,
  { isPut, scene, shown }: Looking,
  view: View,
) => {
  try {
    if (shown !== 'awake')
      sessionStorage.setItem(
        KEY,
        JSON.stringify({
          canvas,
          drawing: scene.drawing,
          isPut,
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
): Pick<Kept, 'isPut' | 'shown' | 'view'> | undefined => {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const { data } = kept.safeParse(JSON.parse(inOurNames(text ?? 'null')));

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
  isPut:   z.boolean().optional(),
  path:    z.string(),
  shown:   z.enum([ 'all', 'part', 'place' ]),
  view:    z.object({
    scale: z.number().positive(),
    x:     z.number(),
    y:     z.number(),
  }),
});
type Kept = z.infer<typeof kept>;
