import {
  changedIn,
  fieldOf,
  fieldsIn,
  goneWith,
  isSameIn,
  markedId,
  marksIn,
  ownMark,
  partLine,
  restMark,
} from '../../layout/index.ts';
import type { Change, NewWork } from '../../layout/index.ts';
import { DIMA, MARK_LETTERS } from '../../wire/index.ts';
import type { Canvas, CanvasPart } from '../../wire/index.ts';
import type { Edits } from './edit-log.ts';

/**
 * Nobody overwrites what they did not see. An edit may say how the part stood when its writer saw it, by its mark; what it
 * touches has to stand like that still, or to be the writer's own work since. With no mark it lands on what is the writer's
 * own, or what nobody touched since the part was made: whoever knows its id saw it after that.
 */

/** why an edit would go over something its writer has not seen, with the line and the mark to send next; none when it may land */
export const whyUnseen = async (
  canvas: Canvas,
  asked: NewWork,
  changes: readonly Change[],
  { edits, keptParts }: History,
): Promise<string | undefined> => {
  // his hand wins; his words over ones he did not see say so by their mark
  const saws = sawsOf(asked, changes);
  if (asked.by === DIMA && ![ ...saws.values() ].some(Boolean)) return undefined;
  const known = historyOf(edits);
  /** the state of the part the mark is of */
  const stoodAt = async (mark: string, id: string, now: CanvasPart) =>
    [ now, ...(known.get(id)?.states ?? []) ].find(
      (state) => ownMark(id, state) === mark,
    ) ??
    (await keptParts(id, now)).find((state) => ownMark(id, state) === mark);
  /** who touched this field last, when it was not the one who asks; none when nobody did since the part was made */
  const otherIn = async (id: string, now: CanvasPart, field: string) => {
    const last = known.get(id)?.fields.get(field);
    if (last && JSON.stringify(fieldOf(now, field)) !== last.value) return HAND;
    if (last)
      return last.isMade || last.by === asked.by ? undefined : nameOf(last.by);
    const kept = await keptParts(id, now);

    return kept.some((one) => !isSameIn(field, one, now)) ? HAND : undefined;
  };
  /** what goes along was put there or changed by another since this part was made */
  const otherWith = async (id: string) => {
    const from = known.get(id)?.made ?? -1;

    for (const one of goneWith(canvas, id)) {
      const now = canvas.get(one);
      if (one === id || !now) continue;
      const touched = known
        .get(one)
        ?.touched.find(({ at, by }) => at > from && by !== asked.by);
      if (touched) return nameOf(touched.by);

      for (const field of fieldsIn(now))
        if ((await otherIn(one, now, field)) === HAND) return HAND;
    }

    return undefined;
  };

  for (const [ id, saw ] of saws) {
    const now = canvas.get(id);
    const change = changes.find((one) => one.id === id);
    if (!now || !change) continue;
    const was =
      saw === undefined
        ? undefined
        : await stoodAt(saw.slice(0, MARK_LETTERS), id, now);
    // a mark nobody knows is of no state there was; and two agents that give no name can't be told apart
    const canBeMine =
      saw === undefined || (was !== undefined && asked.by !== undefined);

    for (const field of touchedBy(asked, now, change.after)) {
      if (was && isSameIn(field, was, now)) continue;
      const other = await otherIn(id, now, field);
      if (other !== undefined || !canBeMine)
        return `${ id } was changed since${ byWhom(other) }. now it is ${ partLine(canvas, id) }`;
    }
    if (
      change.after ||
      (saw !== undefined && restMark(canvas, id) === saw.slice(MARK_LETTERS))
    )
      continue;
    const other = await otherWith(id);
    if (other !== undefined || !canBeMine)
      return `what goes with ${ id } was changed since${ byWhom(other) }. now it is ${ partLine(canvas, id) }, with ${ withIt(canvas, id) }`;
  }

  return undefined;
};

const byWhom = (other: string | undefined) =>
  other === undefined ? '' : `, by ${ other }`;
const withIt = (canvas: Canvas, id: string) =>
  [ ...goneWith(canvas, id) ]
    .filter((one) => one !== id)
    .map((one) => markedId(canvas, one))
    .join(' ') || 'nothing in it and no arrow on it';

/** the parts an edit is about, each with the mark that came with it; what a layout moves to make room is nobody's word */
const sawsOf = (
  asked: NewWork,
  changes: readonly Change[],
): ReadonlyMap<string, string | undefined> => {
  switch (asked.does) {
    case 'change':
    case 'delete':
    case 'move':
      return new Map([[ asked.part, asked.saw ]]);
    case 'dig': {
      const marks = marksIn(asked.draw);

      return new Map(
        changes.flatMap(({ before, id }) =>
          before && id !== asked.part ? [ [ id, marks.get(id) ] as const ] : [],
        ),
      );
    }
    case 'free':
      return new Map(asked.part === undefined ? [] : [[ asked.part, asked.saw ]]);
    case 'add':
    case 'tidy':
      return new Map();
    default:
      return asked satisfies never;
  }
};

const touchedBy = (
  { does }: NewWork,
  now: CanvasPart,
  after: CanvasPart | undefined,
): readonly string[] => {
  if (!after) return fieldsIn(now);
  const fields = changedIn(now, after);

  // to make room is no word on a part
  return does === 'dig' ? fields.filter((field) => !PLACED.has(field)) : fields;
};
const PLACED: ReadonlySet<string> = new Set([ 'at', 'in', 'pin', 'size' ]);

/** what the log tells of each part: when it was made, who touched which field last, and every touch */
const historyOf = (edits: Edits): ReadonlyMap<string, Known> => {
  const known = new Map<string, Known>();

  for (const [ at, { asked, changes, is }] of [ ...edits.values() ].entries()) {
    if (is !== 'done') continue;

    for (const { after, before, id } of changes) {
      const one: Known = known.get(id) ?? {
        fields:  new Map(),
        // one that a parts file drew was there before the first edit
        made:    before ? -1 : at,
        states:  [],
        touched: [],
      };
      const isMade = !before && !known.has(id);
      known.set(id, one);
      one.touched.push({ at, by: asked.by });
      one.states.push(
        ...[ before, after ].filter((state) => state !== undefined),
      );
      if (!after) continue;

      for (const field of fieldsIn(before, after)) {
        const value = JSON.stringify(fieldOf(after, field));
        const last = one.fields.get(field);
        // one that comes back has the words of whoever wrote them
        const isSame = before
          ? isSameIn(field, before, after)
          : last?.value === value;
        if (!isSame || isMade)
          one.fields.set(field, { by: asked.by, isMade, value });
      }
    }
  }

  return known;
};

const nameOf = (by: string | undefined) => by ?? 'an agent';
/** the file was changed past vellum */
const HAND = 'git or a hand';

interface Known {
  fields: Map<
    string,
    { by: string | undefined; isMade: boolean; value: string | undefined }
  >;
  made:    number;
  states:  CanvasPart[];
  touched: { at: number; by: string | undefined }[];
}

interface History {
  edits:     Edits;
  /** the part in the drawings a checkout or a hand replaced, where it stood otherwise than now */
  keptParts: (id: string, now: CanvasPart) => Promise<readonly CanvasPart[]>;
}
