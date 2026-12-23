import { partShapes } from '../../wire/index.ts';
import type { CanvasEdit, Kind, CanvasPart as Part } from '../../wire/index.ts';
import {
  isArrow,
  isPlaced,
  jsonOf,
  kindOf,
  letterOf,
  numberOf,
  slipOf,
} from './canvas-file.ts';
import type { Canvas } from './canvas-file.ts';

/**
 * One edit on a canvas as plain functions: what it makes of the parts, with each
 * part before and after, or why it can't be. No disk and no clock in here.
 */

/** the canvas with the edit in it; `highest` is the highest number of each kind ever given on this machine */
export const applyEdit = (
  canvas: Canvas,
  edit: Exclude<CanvasEdit, { does: 'undo' }>,
  highest: Highest,
): Applied => {
  switch (edit.does) {
    case 'add': {
      const id = `${ letterOf(edit.kind) }${ nextNumber(canvas, edit.kind, highest) }`;

      return putPart(canvas, id, edit.part);
    }
    case 'change': {
      const { part: id, set } = edit;
      const part = canvas.get(id);
      if (!part) return missing(id);
      const moved = [ 'at', 'in' ].find((field) => field in set);
      if (moved) return refused(`${ moved } is changed by a move`);

      return putPart(
        canvas,
        id,
        Object.fromEntries(
          Object.entries({ ...part, ...set }).filter(
            ([ , value ]) => value !== null,
          ),
        ),
      );
    }
    case 'move': {
      const { at, part: id } = edit;
      const part = canvas.get(id);
      if (!part) return missing(id);
      if (!isPlaced(part))
        return refused(`${ id } is an arrow: it goes where its ends go`);
      const into = edit.in === undefined ? part.in : (edit.in ?? undefined);
      if (into !== undefined && !canvas.has(into)) return missing(into);
      if (into !== undefined && isInside(canvas, into, id))
        return refused(`${ id } cannot sit inside itself`);
      const [ x, y ] = placeOf(canvas, id);
      const [ left, top ] = into === undefined ? [ 0, 0 ] : placeOf(canvas, into);
      const { in: _from, ...rest } = part;

      return putPart(canvas, id, {
        ...rest,
        at: at ?? [ x - left, y - top ],
        ...(into === undefined ? {} : { in: into }),
      });
    }
    case 'delete': {
      if (!canvas.has(edit.part)) return missing(edit.part);
      const gone = new Set(
        [ ...canvas.keys() ].filter((id) => isInside(canvas, id, edit.part)),
      );

      for (const [ id, part ] of canvas)
        if (isArrow(part) && (gone.has(part.from) || gone.has(part.to)))
          gone.add(id);

      return done(
        canvas,
        edit.part,
        [ ...gone ].map((id) => {
          const before = canvas.get(id);
          const lost =
            before && isArrow(before)
              ? [ before.from, before.to ].filter((end) => !canvas.has(end))
              : [];

          return { before, id, ...(lost.length > 0 ? { lost } : {}) };
        }),
      );
    }
    default:
      return edit satisfies never;
  }
};

/** gives back all that one delete took, or says what stands in its way */
export const applyUndo = (
  canvas: Canvas,
  part: string,
  taken: readonly Change[],
): Applied => {
  const back = new Map(
    taken.flatMap(({ before, id }) => (before ? [ [ id, before ] as const ] : [])),
  );
  // an end that was gone before the delete too: the arrow stood that way, and may again
  const wasLost = new Set(taken.flatMap(({ lost = [] }) => lost));
  const doubled = [ ...back.keys() ].find((id) => canvas.has(id));
  if (doubled) return refused(`${ doubled } is there already`);
  const next = new Map([ ...canvas, ...back ]);

  for (const [ id, one ] of back) {
    const needs = isArrow(one) ? [ one.from, one.to ] : [ one.in ];
    const lost = needs.find(
      (need) => need !== undefined && !next.has(need) && !wasLost.has(need),
    );
    if (lost) return refused(`${ lost } is gone, and ${ id } needs it`);
  }

  return done(
    canvas,
    part,
    [ ...back ].map(([ id, after ]) => ({ after, id })),
  );
};

/** every part the edit was about stands as it left it, so it is in the file */
export const isIn = (canvas: Canvas, changes: readonly Change[]) =>
  changes.every(({ after, id }) => {
    const now = canvas.get(id);

    return after && now
      ? jsonOf(id, now) === jsonOf(id, after)
      : after === undefined && now === undefined;
  });

/** the arrows with an end that is not there: in the file, and in no drawing */
export const looseArrows = (canvas: Canvas) =>
  [ ...canvas ].flatMap(([ id, part ]) => {
    const lost =
      isArrow(part) && [ part.from, part.to ].find((end) => !canvas.has(end));

    return lost ? [{ id, lost }] : [];
  });

/** where a part stands on the whole canvas */
export const placeOf = (canvas: Canvas, id: string): [number, number] => {
  let x = 0;
  let y = 0;

  for (let at: string | undefined = id; at !== undefined;) {
    const part = canvas.get(at);
    if (!isPlaced(part)) break;
    x += part.at[ 0 ];
    y += part.at[ 1 ];
    at = part.in;
  }

  return [ x, y ];
};

/** the highest number of each kind among these ids and the ones before */
export const highestOf = (
  ids: Iterable<string>,
  before: Highest = {},
): Highest => {
  const highest = { ...before };

  for (const id of ids) {
    const kind = kindOf(id);
    highest[ kind ] = Math.max(highest[ kind ] ?? 0, numberOf(id));
  }

  return highest;
};

/** never one that was given before, also when its part is gone; an arrow in the file can still name one that is */
const nextNumber = (canvas: Canvas, kind: Kind, highest: Highest) => {
  const named = [ ...canvas.values() ]
    .flatMap((part) => (isArrow(part) ? [ part.from, part.to ] : []))
    .filter((id) => kindOf(id) === kind)
    .map(numberOf);

  return (
    1 + Math.max(0, highestOf(canvas.keys(), highest)[ kind ] ?? 0, ...named)
  );
};

/** the part itself, and all that sits in it at any depth */
const isInside = (canvas: Canvas, id: string, outer: string) => {
  for (let at: string | undefined = id; at !== undefined;) {
    if (at === outer) return true;
    const part = canvas.get(at);
    at = isPlaced(part) ? part.in : undefined;
  }

  return false;
};

/** one part new or changed; what it leans on has to be there */
const putPart = (canvas: Canvas, id: string, asked: unknown): Applied => {
  const read = partShapes[ kindOf(id) ].safeParse(asked);
  if (!read.success) return refused(`${ id } ${ slipOf(read.error) }`);
  const part: Part = read.data;
  const before = canvas.get(id);
  if (isArrow(part)) {
    const old = before && isArrow(before) ? [ before.from, before.to ] : [];

    for (const [ index, end ] of [ part.from, part.to ].entries()) {
      if (kindOf(end) === 'arrow')
        return refused(`${ end } is an arrow, and an arrow ends on a part`);
      // one that lost its end earlier may still get other words
      if (!canvas.has(end) && old[ index ] !== end) return missing(end);
    }
    if (part.from === part.to)
      return refused(`an arrow from ${ part.from } to itself shows nothing`);
  } else if (part.in !== undefined && !canvas.has(part.in))
    return missing(part.in);

  return done(canvas, id, [{ after: part, before, id }]);
};

const done = (
  canvas: Canvas,
  part: string,
  changes: readonly Change[],
): Applied => {
  const next = new Map(canvas);

  for (const { after, id } of changes)
    if (after) next.set(id, after);
    else next.delete(id);

  return { canvas: next, changes, part };
};

const refused = (why: string) => ({ refused: why });
const missing = (id: string) => refused(`there is no ${ id }`);

export type Highest = Partial<Record<Kind, number>>;

/** one part as an edit found it and left it; none before is a new one, none after a deleted one */
export interface Change {
  after?:  Part | undefined;
  before?: Part | undefined;
  id:      string;
  /** the ends of a deleted arrow that were not there any more */
  lost?:   readonly string[] | undefined;
}

export type Applied =
  | {
      canvas:  Canvas;
      changes: readonly Change[];
      /** the part it was asked for */
      part:    string;
    }
  | { refused: string };
