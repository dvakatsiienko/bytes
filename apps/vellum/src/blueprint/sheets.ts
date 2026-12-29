import { groundsIn, rectsOf, seenOver } from '../../layout/index.ts';
import type { Route, Seen } from '../../layout/index.ts';
import type { BlueprintPart } from '../../wire/index.ts';
import { isArrow, isLoose, isWithin, leansOn } from '../../wire/index.ts';
import { depthOf } from '@/blueprint/place.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import type { Drawn, Sheet } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';

/**
 * An open level lies over the drawing as a sheet of its own, and one that is open in it over that. What lies under a sheet is drawn as if
 * the level were closed, its arrows too, so nothing there moves when it opens; an arrow with an end in a level lies on that one's sheet.
 */
export const sheetsOf = (
  file: Parts,
  open: ReadonlySet<string>,
  seen: Seen,
  rects: ReadonlyMap<string, Rect>,
  /** how the arrows of one sheet run */
  routesIn: (
    at: number,
    parts: Parts,
    rects: ReadonlyMap<string, Rect>,
  ) => ReadonlyMap<string, Route>,
): Sheets => {
  const { parts } = seen;
  const levels = [ ...open ]
    .filter((id) => rects.has(id))
    .toSorted((a, b) => depthOf(file, a) - depthOf(file, b));
  if (levels.length === 0) {
    const routes = routesIn(0, parts, rects);
    const grounds = groundsIn(parts, rects);

    return {
      grounds,
      laid:    [{ parts, rects, routes }],
      routes,
      sheetOf: () => 0,
      sheets:  [{ grounds, rects, routes }],
    };
  }
  const isInside = (end: string, level: string) =>
    isLoose(end)
      ? leansOn(end) === level || isWithin(file, leansOn(end) ?? '', level)
      : isWithin(file, end, level);
  const sheetOf = (id: string) => {
    const part = file.get(id);

    return (
      levels.findLastIndex((level) =>
        part && isArrow(part)
          ? isInside(part.from, level) || isInside(part.to, level)
          : id === level || isWithin(file, id, level),
      ) + 1
    );
  };
  const on = new Map([ ...parts.keys() ].map((id) => [ id, sheetOf(id) ]));
  const laid: Laid[] = [];
  const sheets = [ undefined, ...levels ].map((level, at): Sheet => {
    const isTop = at === levels.length;
    const then = isTop ? seen : seenOver(file, new Set(levels.slice(0, at)));
    const all = isTop ? rects : rectsOf(then.parts);
    // what is one arrow with others while the level over it is closed is itself again, and runs as they did
    const own = Map.groupBy(
      [ ...parts ].filter(([ id, part ]) => on.get(id) === at && isArrow(part)),
      ([ id ]) => then.drawnAs(id),
    );
    const its = new Map<string, BlueprintPart>();

    for (const [ id, part ] of then.parts) {
      if (!isArrow(part)) {
        if (level === undefined || id === level || isWithin(file, id, level))
          its.set(id, part);
        continue;
      }
      if (
        level !== undefined &&
        !isInside(part.from, level) &&
        !isInside(part.to, level)
      )
        continue;

      for (const [ one, arrow ] of own.get(id) ?? ([[ id, part ]] as const))
        its.set(one, arrow);

      // one end may stand under the sheet
      for (const end of [ part.from, part.to ]) {
        const [ stands, section ] = [ then.parts.get(end), leansOn(end) ];
        if (stands) its.set(end, stands);
        else if (section !== undefined && then.parts.has(section))
          its.set(section, then.parts.get(section) as BlueprintPart);
      }
    }
    const itsRects =
      level === undefined
        ? all
        : new Map([ ...all ].filter(([ id ]) => its.has(id)));
    const routes = routesIn(at, its, itsRects);
    laid.push({ parts: its, rects: itsRects, routes });
    const ownRects = new Map([ ...rects ].filter(([ id ]) => on.get(id) === at));
    // what the next level's tile stands on is a ground, open or closed
    const next = levels[ at ];
    const tile = next === undefined ? undefined : all.get(next);
    const standing = new Map(ownRects);
    if (next !== undefined && tile) standing.set(next, tile);

    return {
      grounds: groundsIn(parts, standing),
      level,
      rects:   ownRects,
      routes:  new Map([ ...routes ].filter(([ id ]) => on.get(id) === at)),
    };
  });

  return {
    grounds: new Set(sheets.flatMap(({ grounds }) => [ ...grounds ])),
    laid,
    routes:  new Map(sheets.flatMap(({ routes }) => [ ...routes ])),
    sheetOf: (id) => on.get(id) ?? 0,
    sheets,
  };
};

/** the topmost sheet at a spot: the drawing under all has no edge */
export const sheetAt = (
  { rects, sheets }: Pick<Drawn, 'rects' | 'sheets'>,
  { x, y }: Point,
) =>
  Math.max(
    0,
    sheets.findLastIndex(({ level }) => {
      const rect = rects.get(level ?? '');

      return (
        rect !== undefined &&
        x >= rect.x &&
        x < rect.x + rect.w &&
        y >= rect.y &&
        y < rect.y + rect.h
      );
    }),
  );

/** what the ways of its arrows were worked out from, for the next time */
export type Laid = Pick<Drawn, 'parts' | 'rects' | 'routes'>;

interface Sheets extends Pick<
  Drawn,
  'grounds' | 'routes' | 'sheetOf' | 'sheets'
> {
  laid: readonly Laid[];
}
