import { kindOf, letterOf, spokenPlace } from '../../wire/index.ts';
import type { Canvas, CanvasSpot, CommentLine } from '../../wire/index.ts';
import { holdTo, spotFrom } from './canvas-comments.ts';
import type { Once } from './canvas-store.ts';
import { meantBy } from './lost-stores.ts';
import type { Corners } from './touched.ts';

/**
 * What was said on a drawing under its old name, told anew for the store of its new one. Nothing else comes along: both
 * logs of edits stay where they are, so each comment is made at home here once, and never asks the old store again.
 */

/** the parts and places its lines name, to be asked for in one go */
export const namedIn = (lines: string) => [
  ...new Set(
    lines.split('\n').flatMap((text) => {
      const line = openedIn(text);
      if (!line?.spot) return [];
      const { near, spot } = line;

      return [ 'part' in spot ? spot.part : spot.in, near?.part ].filter(
        (id) => id !== undefined,
      );
    }),
  ),
];

/** the lines of both, the old ones first; done again after a death it adds what is not there yet */
export const joinLines = (
  { had, lines }: { had: string; lines: string },
  /** by how much the old ones' numbers go up, where the new name had comments of its own */
  above: number,
  sides: Sides,
) => {
  const known = new Map(
    objectsIn(had).map((line) => [ line.id, line.comment ] as const),
  );
  // the ones that were told here already keep the number they got
  const given = new Map(
    objectsIn(lines).flatMap(({ comment, id, kind }) =>
      kind === 'open' && known.has(id)
        ? [ [ comment, known.get(id) ] as const ]
        : [],
    ),
  );
  const up = (number: unknown) =>
    given.get(number) ?? (typeof number === 'number' ? number + above : number);
  const came = lines.split('\n').flatMap((text) => {
    const line = objectOf(text);
    // one that nobody can read stays as it is, and is counted as such
    if (!line) return text.trim() === '' || had.includes(text) ? [] : [ text ];
    if (known.has(line.id)) return [];
    const { drawn, ...said } = numberedBy(line, up);
    // what he drew lies in the log that stays behind, so a call with nothing else in it says nothing here
    if (drawn !== undefined && [ said.comments, said.done ].flat().length === 0)
      return [];

    return [ JSON.stringify(line.kind === 'open' ? atHome(said, sides) : said) ];
  });

  return `${ (given.size > 0 ? [ had.trimEnd(), ...came ] : [ ...came, had.trimEnd() ]).filter(Boolean).join('\n') }\n`;
};

const numberedBy = (line: Said, up: (number: unknown) => unknown): Said =>
  Object.fromEntries(
    Object.entries(line).map(([ field, value ]) => {
      if (field === 'comment') return [ field, up(value) ];

      return [ 'comments', 'done', 'twins' ].includes(field) &&
        Array.isArray(value)
        ? [ field, value.map(up) ]
        : [ field, value ];
    }),
  );

/** where it stood under the old name, as this drawing's own log would have kept it */
const atHome = (line: Said, { is, was }: Sides): Said => {
  const { drawing = 0, near, spot } = line as unknown as Opened;
  if (!spot) return line;
  const isOfLast = drawing === was.drawing;
  const said = { ...line, drawing: isOfLast ? is.drawing : OF_NONE };
  const isSame = (id: string) => isSamePart(id, { is, was });
  if ('part' in spot)
    return isSame(spot.part)
      ? said
      : { ...said, spot: { part: nobodyLike(spot.part) } };
  if (spot.in === undefined && !isOfLast) return said;
  const held = holdTo(
    spotFrom(spot, was.corners, 1),
    near,
    was.drawn,
    was.gone,
  );
  const placed = spotFrom(held.spot, is.cornersThen, -1);
  const home =
    'at' in placed && placed.in !== undefined && !isSame(placed.in)
      ? { ...placed, in: nobodyLike(placed.in) }
      : placed;
  if (!near) return { ...said, spot: home };
  const isKnown =
    isSame(near.part) &&
    (is.drawn.has(near.part) || is.gone.get(near.part)?.by !== undefined);

  return {
    ...said,
    near: isKnown
      ? near
      : {
          ...near,
          gone: held.adrift ?? {
            part:   near.part,
            spoken: spokenPlace(was.drawn, { part: near.part }),
          },
          part: isSame(near.part) ? near.part : nobodyLike(near.part),
        },
    spot: home,
  };
};

/** a number may have been given again under the new name, or by a hand: then what has it now is a stranger */
const isSamePart = (id: string, { is, was }: Sides) => {
  if (is.made.has(id)) return false;
  const isUnsure = is.unsure.has(id);
  const now =
    is.drawn.get(id) ?? (isUnsure ? is.gone.get(id)?.part : undefined);
  if (!now || (was.drawn.has(id) && !isUnsure)) return true;
  const once = was.drawn.get(id) ?? was.gone.get(id)?.part;

  return once !== undefined && meantBy(id, once) === meantBy(id, now);
};
/** no part has the number 0 */
const nobodyLike = (id: string) => `${ letterOf(kindOf(id)) }0`;
/** of a drawing that this name never had */
const OF_NONE = -1;

const objectOf = (text: string): Said | undefined => {
  try {
    const said: unknown = JSON.parse(text);

    return typeof said === 'object' && said !== null && !Array.isArray(said)
      ? (said as Said)
      : undefined;
  } catch {
    return undefined;
  }
};
const objectsIn = (lines: string): Said[] =>
  lines.split('\n').flatMap((text) => {
    const line = objectOf(text);

    return line ? [ line ] : [];
  });
const openedIn = (text: string) => {
  const line = objectOf(text);

  return line?.kind === 'open' ? (line as unknown as Opened) : undefined;
};

type Said = Record<string, unknown>;
type Opened = Extract<CommentLine, { kind: 'open' }> & {
  spot?: CanvasSpot | undefined;
};

/** the drawing as it was last under its old name, and as it is under this one */
interface Sides {
  is: {
    /** how far each corner had gone in this log as the drawing came */
    cornersThen: Corners;
    drawing:     number;
    drawn:       Canvas;
    gone:        ReadonlyMap<string, Once>;
    /** the parts that edits made here since */
    made:        ReadonlySet<string>;
    /** the ones that edits made here before, while nothing says that the drawing came later than they did */
    unsure:      ReadonlySet<string>;
  };
  was: {
    corners: Corners;
    drawing: number;
    drawn:   Canvas;
    gone:    ReadonlyMap<string, Once>;
  };
}
