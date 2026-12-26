import { applyEdit, copyOf } from '../../layout/index.ts';
import type { Highest, Hold } from '../../layout/index.ts';
import type { CopyEdit } from '../../wire/index.ts';
import { DIMA, isLevel } from '../../wire/index.ts';
import { rootsOf, roundAll } from '@/canvas/group.ts';
import { sectionAt } from '@/canvas/hand.ts';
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

/** the copies so far from where he saw the first ones, and how all else stands aside for them */
export const copiesAt = (
  drawn: Drawn,
  file: Parts,
  { parts, roots }: Copied,
  { by, into: all }: Spot,
  highest: Highest,
): { edit: Pick<CopyEdit, 'does' | 'parts' | 'roots'>; hold: Hold } => {
  const edit = {
    does:  'copy' as const,
    parts,
    roots: roots.map(({ id, in: was, off: wasOff, rect }) => {
      const wanted = all === undefined ? was : (all ?? undefined);
      // the section may be gone since: then it stands on the desk
      const around = wanted === undefined ? undefined : drawn.rects.get(wanted);
      const into = around ? wanted : undefined;
      const { x, y } = around ?? { x: 0, y: 0 };
      const off = into === was ? wasOff : NO_OFF;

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

/** right and down of the one before, so both are seen */
export const besideOf = ({ by, into }: Spot): Spot => ({
  by: { x: by.x + BESIDE_PX, y: by.y + BESIDE_PX },
  into,
});
const BESIDE_PX = 20;

/** where what he copied goes: round his mouse if that went on since, else beside the one before, or into the middle of what he sees when that is out of his sight */
export const pastedAt = (
  drawn: Drawn,
  file: Parts,
  open: ReadonlySet<string>,
  { roots }: Copied,
  { before, mouse, sight }: Looks,
): Spot | { closed: string } => {
  const ids = roots.map(({ id }) => id);
  const round = roundAll(
    new Map(roots.map(({ id, rect }) => [ id, rect ])),
    ids,
  ) as Rect;
  // a copy of a section is never meant to go into that one
  const own = new Set(ids);
  const middleTo = ({ x, y }: Point) => ({
    x: Math.round(x - round.x - round.w / 2),
    y: Math.round(y - round.y - round.h / 2),
  });
  if (mouse) {
    const over = sectionAt(drawn, own, mouse);
    if (over !== undefined && isLevel(file.get(over)) && !open.has(over))
      return { closed: over };

    return { by: middleTo(mouse), into: over ?? null };
  }
  const beside = besideOf(before);
  const isSeen =
    isHalfSeen(round.x + beside.by.x, round.w, sight.x, sight.w) &&
    isHalfSeen(round.y + beside.by.y, round.h, sight.y, sight.h);
  if (isSeen) return beside;
  const middle = { x: sight.x + sight.w / 2, y: sight.y + sight.h / 2 };
  const closed = [ ...file ].flatMap(([ id, part ]) =>
    isLevel(part) && !open.has(id) ? [ id ] : [],
  );

  return {
    by:   middleTo(middle),
    into: sectionAt(drawn, new Set([ ...own, ...closed ]), middle) ?? null,
  };
};
/** half of it is in his sight, or it takes half of that */
const isHalfSeen = (at: number, long: number, from: number, room: number) =>
  Math.min(at + long, from + room) - Math.max(at, from) >=
  Math.min(long, room) / 2;

interface Looks {
  /** the copy he made last, or what he copied */
  before: Spot;
  /** none while it rests where it was then */
  mouse:  Point | undefined;
  sight:  Rect;
}

export interface Spot {
  /** how far from where he saw the first ones */
  by:   Point;
  /** the section they all go into, null for none; unsaid each goes into the one its own first stands in */
  into: string | null | undefined;
}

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
