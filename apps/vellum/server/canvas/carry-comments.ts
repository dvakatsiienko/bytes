import {
  isArrow,
  isPlaced,
  kindOf,
  letterOf,
  placeOf,
  spokenPlace,
} from '../../wire/index.ts';
import type {
  Canvas,
  CanvasSpot,
  CommentLine,
  CommentView,
  Near,
} from '../../wire/index.ts';
import { spotFrom } from './canvas-comments.ts';
import { meantBy } from './lost-stores.ts';
import type { Corners } from './touched.ts';

/**
 * What was said on a drawing under its old name, for the store of its new one, on which nobody said a word yet. The two
 * drawings alone tell where each comment is: the old one as it was last and the new one as it is. No log is asked what became
 * of a part between, so a part that says something else is another one, and a comment on it says that it is gone.
 */
export const carried = (
  lines: string,
  /** as the old drawing showed them last */
  shown: readonly CommentView[],
  sides: Sides,
) => {
  const views = new Map(shown.map((view) => [ view.fold?.opened, view ]));
  const came = lines.split('\n').flatMap((text) => {
    const line = lineIn(text);
    // one that nobody can read stays as it is, and is counted as such
    if (!line) return text.trim() === '' ? [] : [ text ];
    if (line.kind === 'printed')
      return [ JSON.stringify({ ...line, isOfOldName: true }) ];
    if (line.kind === 'sent') {
      // what he drew lies in the log that stays behind, so a call with nothing else in it says nothing here
      const { drawn, ...said } = line;

      return drawn && said.comments.length + said.done.length === 0
        ? []
        : [ JSON.stringify(said) ];
    }
    const view = line.kind === 'open' ? views.get(line.id) : undefined;

    return [
      line.kind === 'open' && view
        ? JSON.stringify({ ...line, ...atHome(line, view, sides) })
        : text,
    ];
  });

  return `${ came.join('\n') }\n`;
};

/** somebody left a comment there; a call with what he drew alone is none, and a line nobody can read may be one */
export const isSaidOn = (lines: string) =>
  lines
    .split('\n')
    .some(
      (text) => text.trim() !== '' && (lineIn(text)?.kind ?? 'open') === 'open',
    );

/** all of the old lines that a join takes along are there already */
export const isCarried = (lines: string, had: string) => {
  const known = new Set(had.split('\n').map((text) => lineIn(text)?.id));

  return lines.split('\n').every((text) => {
    const line = lineIn(text);

    return !line || line.kind === 'sent' || known.has(line.id);
  });
};

/** where it is in the new drawing: on the same part, by the same one, or where it stood */
const atHome = (
  { drawing = 0, near }: Opened,
  { adrift, spot }: CommentView,
  { is, was }: Sides,
) => {
  if (!spot) return {};
  const isSame = (id: string): boolean => {
    const [ before, now ] = [ was.drawn.get(id), is.drawn.get(id) ];
    if (!before || !now || meantBy(id, before) !== meantBy(id, now))
      return false;

    // an arrow with no words is told by what it runs between, and each drawing has an a1 from b1 to b2
    return (
      !isArrow(before) ||
      !!before.text ||
      [ before.from, before.to ].every(
        (end) => isSame(end) || !(was.drawn.has(end) || is.drawn.has(end)),
      )
    );
  };
  // the drawing it was said on may be an older one of that name
  const said = { drawing: drawing === was.drawing ? is.drawing : OF_NONE };
  if ('part' in spot)
    return {
      ...said,
      spot: isSame(spot.part) ? spot : { part: nobodyLike(spot.part) },
    };
  const {
    at: [ x, y ],
    in: section,
  } = spot;
  const isHeld = near !== undefined && !adrift && isSame(near.part);
  const held = isHeld || !near ? near : goneFrom(near, adrift, was.drawn);
  // its section was gone already
  if (section !== undefined && !was.drawn.has(section))
    return { ...said, near: held, spot: { ...spot, in: nobodyLike(section) } };
  if (section !== undefined && !isSame(section) && !isHeld) {
    const [ left, top ] = placeOf(was.drawn, section);

    // where he saw it, on the bare canvas
    return {
      ...said,
      near:
        held ??
        goneFrom(
          { from: [ 0, 0 ], off: [ 0, 0 ], part: section },
          adrift,
          was.drawn,
        ),
      spot: { at: [ x + left, y + top ] as [number, number] },
    };
  }
  const went =
    section === undefined ? NOWHERE : cornerWent(section, { is, was });

  return {
    ...said,
    near: held,
    spot: spotFrom({ ...spot, at: [ x - went[ 0 ], y - went[ 1 ] ] }, is.corners, -1),
  };
};
const goneFrom = (near: Near, adrift: CommentView[ 'adrift' ], was: Canvas) => ({
  ...near,
  gone: adrift ?? {
    part:   near.part,
    spoken: spokenPlace(was, { part: near.part }),
  },
  part: nobodyLike(near.part),
});
/** how far the corner of a section went out while its other side stood: what stands in it is counted from there */
const cornerWent = (id: string, { is, was }: Sides) => {
  const [ before, now ] = [ was.drawn.get(id), is.drawn.get(id) ];
  if (!isPlaced(before) || !isPlaced(now)) return NOWHERE;

  return ([ 0, 1 ] as const).map((axis) =>
    before.at[ axis ] + before.size[ axis ] === now.at[ axis ] + now.size[ axis ]
      ? now.at[ axis ] - before.at[ axis ]
      : 0,
  ) as [number, number];
};
const NOWHERE = [ 0, 0 ] as const;
/** no part has the number 0 */
const nobodyLike = (id: string) => `${ letterOf(kindOf(id)) }0`;
/** of a drawing that this name never had */
const OF_NONE = -1;

const lineIn = (text: string): CommentLine | undefined => {
  try {
    const said: unknown = JSON.parse(text);

    return typeof said === 'object' && said !== null && 'kind' in said
      ? (said as CommentLine)
      : undefined;
  } catch {
    return undefined;
  }
};

type Opened = Extract<CommentLine, { kind: 'open' }> & {
  spot?: CanvasSpot | undefined;
};

/** the drawing as it was last under its old name, and as it is under this one */
interface Sides {
  is:  Side;
  was: Side;
}

interface Side {
  corners: Corners;
  drawing: number;
  drawn:   Canvas;
}
