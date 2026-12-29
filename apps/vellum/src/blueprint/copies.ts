import { applyEdit, copyOf } from '../../layout/index.ts';
import type { Highest, Hold } from '../../layout/index.ts';
import type { CopyEdit } from '../../wire/index.ts';
import { DIMA, isLevel, isWithin } from '../../wire/index.ts';
import { rootsOf, roundAll } from '@/blueprint/group.ts';
import { isCarried, sectionAt } from '@/blueprint/hand.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import { sheetAt } from '@/blueprint/sheets.ts';
import type { Drawn } from '@/blueprint/view.ts';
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

/** where in the file each of them goes, so far from where he saw it */
export const placesAt = (
  drawn: Drawn,
  { roots }: Pick<Copied, 'roots'>,
  { by, into: all }: Spot,
): CopyEdit[ 'roots' ] =>
  roots.map(({ id, in: was, off: wasOff, rect }) => {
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
  });

/** the copies at their places, and how all else stands aside for them */
export const copiesAt = (
  drawn: Drawn,
  file: Parts,
  parts: Copied[ 'parts' ],
  roots: CopyEdit[ 'roots' ],
  highest: Highest,
): { edit: Pick<CopyEdit, 'does' | 'parts' | 'roots'>; hold: Hold } => {
  const edit = { does: 'copy' as const, parts, roots };
  const made = applyEdit(file, { ...edit, by: DIMA, id: 'his' }, highest);

  return {
    edit,
    hold: ('refused' in made
      ? drawn.seen
      : drawn.seen.after(made.blueprint)
    ).hold(),
  };
};

/** where the first ones stand */
export const HERE: Spot = { by: { x: 0, y: 0 }, into: undefined };

/** right and down of the one before, so both are seen */
export const besideOf = ({ by, into }: Spot): Spot => ({
  by: { x: by.x + BESIDE_PX, y: by.y + BESIDE_PX },
  into,
});
const BESIDE_PX = 20;

/** where what he copied or cut goes: round his mouse if that went on since, else to `resting`, or into the middle of what he sees when that is out of his sight */
export const pastedAt = (
  drawn: Drawn,
  file: Parts,
  open: ReadonlySet<string>,
  { roots }: Copied,
  { mouse, resting, sight }: Looks,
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
  // over what an open level dims it is as if off the drawing
  if (mouse && sheetAt(drawn, mouse) === drawn.sheets.length - 1) {
    const over = sectionAt(drawn, own, mouse);
    if (over !== undefined && isLevel(file.get(over)) && !open.has(over))
      return { closed: over };

    return { by: middleTo(mouse), into: over ?? null };
  }
  // nor under the open level, unless it is that one he copied
  const { level } = drawn.near;
  const top =
    level !== undefined && !isCarried(file, level, own) ? level : undefined;
  const goesTo = (root: Copied[ 'roots' ][ number ]) =>
    resting.into === undefined ? root.in : (resting.into ?? undefined);
  const isUnder =
    top !== undefined &&
    roots.some((root) => {
      const into = goesTo(root);

      return into !== top && (into === undefined || !isWithin(file, into, top));
    });
  const isSeen =
    !isUnder &&
    isHalfSeen(round.x + resting.by.x, round.w, sight.x, sight.w) &&
    isHalfSeen(round.y + resting.by.y, round.h, sight.y, sight.h);
  // what he cut stays where it is
  if (isSeen && resting === HERE) return HERE;
  if (isSeen) {
    const closed = roots
      .map(goesTo)
      .find((id) => id !== undefined && isLevel(file.get(id)) && !open.has(id));

    return closed === undefined ? resting : { closed };
  }
  const middle = middleSeen(sight, drawn.rects.get(top ?? ''));
  const closed = [ ...file ].flatMap(([ id, part ]) =>
    isLevel(part) && !open.has(id) ? [ id ] : [],
  );

  return {
    by:   middleTo(middle),
    into: sectionAt(drawn, new Set([ ...own, ...closed ]), middle) ?? null,
  };
};
/** the middle of what he sees of the open level; of the level where he sees none of it */
const middleSeen = (sight: Rect, level: Rect | undefined): Point => {
  const along = (from: number, long: number, at: number, room: number) => {
    const [ start, end ] = [ Math.max(from, at), Math.min(from + long, at + room) ];

    return start < end ? (start + end) / 2 : at + room / 2;
  };
  const { h, w, x, y } = level ?? sight;

  return {
    x: along(sight.x, sight.w, x, w),
    y: along(sight.y, sight.h, y, h),
  };
};
/** half of it is in his sight, or it takes half of that */
const isHalfSeen = (at: number, long: number, from: number, room: number) =>
  Math.min(at + long, from + room) - Math.max(at, from) >=
  Math.min(long, room) / 2;

interface Looks {
  /** none while it rests where it was then */
  mouse:   Point | undefined;
  resting: Spot;
  sight:   Rect;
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
