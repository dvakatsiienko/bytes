import { applyEdit, copyOf } from '../../layout/index.ts';
import type { Highest, Hold } from '../../layout/index.ts';
import type { CopyEdit } from '../../wire/index.ts';
import { DIMA } from '../../wire/index.ts';
import { rootsOf } from '@/canvas/group.ts';
import type { Parts, Point } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';
import type { Rect } from '@/geometry';

/** what he copies, as it is this moment: what becomes of it later changes no copy. None for arrows alone, which go with their ends */
export const copiedNow = (
  { rects, seen }: Drawn,
  file: Parts,
  ids: readonly string[],
): Copied | undefined => {
  const roots = rootsOf(file, ids).flatMap((id) => {
    const [ part, rect ] = [ file.get(id), rects.get(id) ];
    if (!part || !rect) return [];
    const into = 'in' in part ? part.in : undefined;

    return [{ id, in: into, off: seen.offOf(id, into) ?? NO_OFF, rect }];
  });

  return roots.length === 0
    ? undefined
    : {
        parts: copyOf(
          file,
          roots.map(({ id }) => id),
        ),
        roots,
      };
};
const NO_OFF = [ 0, 0 ] as const;

/** the copies so far from where he saw the first ones, each in the section that one is in, and how all else stands aside for them */
export const copiesAt = (
  drawn: Drawn,
  file: Parts,
  { parts, roots }: Copied,
  by: Point,
  highest: Highest,
): { edit: Pick<CopyEdit, 'does' | 'parts' | 'roots'>; hold: Hold } => {
  const edit = {
    does:  'copy' as const,
    parts,
    roots: roots.map(({ id, in: was, off, rect }) => {
      // the section may be gone since: then it stands on the desk
      const around = was === undefined ? undefined : drawn.rects.get(was);
      const into = around ? was : undefined;
      const { x, y } = around ?? { x: 0, y: 0 };

      return {
        at: drawn.seen.fileAt(into, [
          rect.x + by.x - x - off[ 0 ],
          rect.y + by.y - y - off[ 1 ],
        ]),
        id,
        in: into ?? null,
      };
    }),
  };
  const made = applyEdit(file, { ...edit, by: DIMA, id: 'his' }, highest);

  return {
    edit,
    hold: ('refused' in made
      ? drawn.seen
      : drawn.seen.after(made.canvas)
    ).hold(),
  };
};

export interface Copied {
  parts: CopyEdit[ 'parts' ];
  roots: readonly {
    id:   string;
    in:   string | undefined;
    /** how far from its place in the file it is drawn, beside what stands aside */
    off:  readonly [number, number];
    /** where he saw it */
    rect: Rect;
  }[];
}
