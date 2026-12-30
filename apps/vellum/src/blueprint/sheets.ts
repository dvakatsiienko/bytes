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
    const [ ends, leaned ] = [ new Set<string>(), new Set<string>() ];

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
        if (stands) {
          its.set(end, stands);
          ends.add(end);
        } else if (section !== undefined && then.parts.has(section)) {
          its.set(section, then.parts.get(section) as BlueprintPart);
          leaned.add(section);
        }
      }
    }
    const itsRects =
      level === undefined
        ? all
        : new Map(
            [ ...all ]
              .filter(([ id ]) => its.has(id))
              .map(([ id, rect ]) => [
                id,
                // a loose end stands by its section's corner, so that one stays
                ends.has(id) && !leaned.has(id)
                  ? shownBeside(
                      rect,
                      levels
                        .slice(0, at)
                        .filter(
                          (one) =>
                            id !== one &&
                            !isWithin(file, id, one) &&
                            !isWithin(file, one, id),
                        )
                        .flatMap((one) => all.get(one) ?? []),
                    )
                  : rect,
              ]),
          );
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

/** the least of a part that shows and is still an end to see */
const SHOWS = 8;
/** what stands beside a level of a part: the whole of it when it is clear of the level */
const besideLevel = (part: Rect, level: Rect): Rect[] => {
  const [ right, bottom ] = [ level.x + level.w, level.y + level.h ];
  const beside = [
    { ...part, w: level.x - part.x },
    { ...part, w: part.x + part.w - right, x: right },
    { ...part, h: level.y - part.y },
    { ...part, h: part.y + part.h - bottom, y: bottom },
  ];
  if (beside.some(({ h, w }) => w >= part.w && h >= part.h)) return [ part ];

  return beside.filter(({ h, w }) => Math.min(h, w) >= SHOWS);
};
/**
 * what an arrow out of a level ends on when the part lies under it, or under one it stands in, the outermost first: the most of that part
 * that shows, or with none the nearest edge of the outermost
 */
const shownBeside = (part: Rect, levels: readonly Rect[]): Rect => {
  const [ shown ] = levels
    .reduce<Rect[]>(
      (left, level) => left.flatMap((piece) => besideLevel(piece, level)),
      [ part ],
    )
    .toSorted((one, other) => other.h * other.w - one.h * one.w);
  const [ level ] = levels;
  if (shown || !level) return shown ?? part;
  const [ right, bottom ] = [ level.x + level.w, level.y + level.h ];
  const [ x, y ] = [ part.x + part.w / 2, part.y + part.h / 2 ];
  const [ nearest ] = [
    { far: x - level.x, rect: { ...part, w: SHOWS, x: level.x - SHOWS } },
    { far: right - x, rect: { ...part, w: SHOWS, x: right } },
    { far: y - level.y, rect: { ...part, h: SHOWS, y: level.y - SHOWS } },
    { far: bottom - y, rect: { ...part, h: SHOWS, y: bottom } },
  ].toSorted((one, other) => one.far - other.far);

  return nearest?.rect ?? part;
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
