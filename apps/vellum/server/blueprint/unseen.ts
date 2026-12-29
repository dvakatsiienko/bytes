import {
  changedIn,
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
import {
  DIMA,
  endsOn,
  isArrow,
  MARK_LETTERS,
  oneLine,
} from '../../wire/index.ts';
import type {
  Blueprint,
  BlueprintEdit,
  BlueprintPart,
  Dug,
} from '../../wire/index.ts';
import type { EditLog, Edits } from './edit-log.ts';
import { PLACED, touchedIn } from './touched.ts';
import type { Touch } from './touched.ts';

/**
 * Nobody overwrites what they did not see. An edit may say how the part stood when its writer saw it, by its mark; what it
 * touches has to stand like that still, or to be the writer's own work since, and nobody else's in between. With no mark it lands on what is the writer's
 * own, or what nobody touched since the part was made: whoever knows its id saw it after that.
 */

/** why an edit would go over something its writer has not seen, with what stands there and the mark to send next; none when it may land */
export const whyUnseen = async (
  blueprint: Blueprint,
  asked: NewWork,
  changes: readonly Change[],
  { log, partsOtherThan }: History,
): Promise<string | undefined> => {
  if (
    (asked.does === 'change' || asked.does === 'delete') &&
    asked.was !== undefined
  ) {
    const { text = '' } = blueprint.get(asked.part) ?? {};
    const his = asked.does === 'change' ? asked.set.text : null;
    if (text !== asked.was && text !== (his ?? ''))
      return `${ asked.part } was changed since: now it says «${ oneLine(text, 80) }»`;
  }
  // his hand wins; his words say themselves what they go over
  const saws = sawsOf(blueprint, asked, changes);
  if (asked.by === DIMA && saws.every(([ , saw ]) => saw === undefined))
    return undefined;
  const known = touchedIn(log);
  /** the state of the part the mark is of */
  const stoodAt = async (mark: string, id: string, now: BlueprintPart) =>
    [ now, ...(known.get(id)?.steps ?? []).map(({ state }) => state) ].find(
      (state) => state && ownMark(id, state) === mark,
    ) ??
    (await partsOtherThan(id, now)).find(
      (state) => ownMark(id, state) === mark,
    );
  /** who touched this field last, when it was not the one who asks; `since` tells which parts he knows by knowing this one */
  const otherIn = (
    id: string,
    now: BlueprintPart,
    field: string,
    since = Number.POSITIVE_INFINITY,
  ) => {
    const touches = known.get(id)?.fields.get(field) ?? [];
    const isSoIn = ({ state }: Touch) =>
      state !== undefined && isSameIn(field, state, now);
    const isMine = ({ at, by, isHand, isMade }: Touch) =>
      (by === asked.by && !isHand) || (isMade && at <= since);
    const byEdit = touches.findLast(({ state }) => state !== undefined);
    const last = byEdit ?? touches.at(-1);
    if (!last) return undefined;
    if (!byEdit || isSoIn(byEdit)) {
      const other = [ last, last.pushedBy ].find((one) => one && !isMine(one));
      if (!other) return undefined;
      if (!other.isHand) return nameOf(other.by);
    }

    // git or a hand brought what stands there: only what he wrote himself is no news to him
    return touches.some(
      (one) => one.by === asked.by && !one.isHand && isSoIn(one),
    )
      ? undefined
      : HAND;
  };
  /** who changed this field after the part stood as the mark says, when it was not the one who asks alone */
  const otherSince = (
    mark: string,
    id: string,
    now: BlueprintPart,
    field: string,
  ) => {
    const steps = known.get(id)?.steps ?? [];
    const at = steps.findLastIndex(
      ({ state }) => state && ownMark(id, state) === mark,
    );
    let was = steps[ at ]?.state;
    if (!was) return HAND;

    for (const { by, isHand, state } of steps.slice(at + 1)) {
      if (!state) continue;
      if (!isSameIn(field, was, state)) {
        if (isHand) return HAND;
        if (by !== asked.by) return nameOf(by);
      }
      was = state;
    }

    return isSameIn(field, was, now) ? undefined : HAND;
  };
  /** what goes along was put there or worded by another, since it stood as in `then` when that is what the writer saw */
  const otherWith = (id: string, then?: Blueprint) => {
    const seen = then && goneWith(then, id);

    for (const one of goneWith(blueprint, id)) {
      const now = blueprint.get(one);
      if (one === id || !now) continue;
      const was = seen?.has(one) ? then?.get(one) : undefined;

      for (const field of fieldsIn(now, was)) {
        if (was && isSameIn(field, was, now)) continue;
        const other = otherIn(one, now, field, known.get(id)?.made ?? -1);
        if (other !== undefined) return other;
      }
    }

    return undefined;
  };
  const sayWhy = (id: string, other: string | undefined, isWith: boolean) =>
    `${ isWith ? 'what goes with ' : '' }${ id } was changed since${ other === undefined ? '' : `, by ${ other }` }. now it is ${ allOf(blueprint, id, isWith) }${ asked.does === 'dig' && isArrow(blueprint.get(id) as BlueprintPart) && !isWith ? '. a dig names no arrow by its id: change it by a command of its own, and leave its line out of the file' : '' }`;

  /** why this part stands in the way; none when its writer saw all that the edit goes over */
  const whyFor = async (id: string, saw: string | undefined) => {
    const now = blueprint.get(id);
    const change = changes.find((one) => one.id === id);
    if (!now || !change) return undefined;
    const own = saw?.slice(0, MARK_LETTERS);
    const was = own === undefined ? undefined : await stoodAt(own, id, now);
    // a mark nobody knows is of no state there was; and two agents that give no name can't be told apart
    const canBeMine =
      saw === undefined || (was !== undefined && asked.by !== undefined);

    const touched = change.after
      ? touchedBy(asked, now, change.after)
      : fieldsIn(now, was);

    for (const field of touched) {
      if (was && isSameIn(field, was, now)) continue;
      const other =
        (own !== undefined && was && canBeMine
          ? otherSince(own, id, now, field)
          : undefined) ?? otherIn(id, now, field);
      if (other !== undefined || !canBeMine)
        return sayWhy(id, other, !change.after);
    }
    if (change.after) return undefined;
    const then =
      saw === undefined
        ? undefined
        : restAsSeen(
            blueprint,
            id,
            saw.slice(MARK_LETTERS),
            asked.by,
            log.edits,
          );
    const other = otherWith(id, then);

    return other !== undefined || (saw !== undefined && !then)
      ? sayWhy(id, other, true)
      : undefined;
  };

  for (const [ id, ...marks ] of saws) {
    let why: string | undefined;

    // one part may stand in a parts file with two marks: what either of them saw was seen
    for (const saw of marks) {
      why = await whyFor(id, saw);
      if (why === undefined) break;
    }
    if (why !== undefined) return why;
  }

  return undefined;
};

/** what the writer of an edit that landed knows of its parts: a mark for what is its own or was read by it, the whole line for what was not */
export const toldOf = (
  before: Blueprint,
  after: Blueprint,
  asked: BlueprintEdit,
  { dug, part }: { dug?: Dug | undefined; part?: string | undefined },
): { marks?: Record<string, string>; now?: string } => {
  const marksOf = (ids: readonly string[]) => ({
    marks: Object.fromEntries(ids.map((id) => [ id, markedId(after, id) ])),
  });
  if (part === undefined) return {};
  if (asked.does === 'add') return marksOf([ part ]);
  if (asked.does === 'dig')
    return marksOf((dug?.made ?? []).map(({ id }) => id));
  if (!('saw' in asked) || asked.saw === undefined || !after.has(part))
    return {};

  return markedId(before, part) === `${ part }~${ asked.saw }`
    ? marksOf([ part ])
    : { now: allOf(after, part, false) };
};

/** the blueprint in which what goes along stood as the mark says: it does now, or did before the writer's own last edits */
const restAsSeen = (
  blueprint: Blueprint,
  id: string,
  mark: string,
  by: string | undefined,
  edits: Edits,
): Blueprint | undefined => {
  const then = new Map(blueprint);
  if (restMark(then, id) === mark) return then;
  if (by === undefined) return undefined;
  let around = goneWith(then, id);
  let looks = 0;

  for (const { asked, changes, is } of [ ...edits.values() ].toReversed()) {
    if (is !== 'done') continue;
    const isAbout = changes.some(
      ({ after, before, id: one }) =>
        around.has(one) ||
        [ after, before ].some(
          (part) =>
            part &&
            (isArrow(part) ? endsOn(part) : [ part.in ]).some(
              (other) => other !== undefined && around.has(other),
            ),
        ),
    );
    if (!isAbout) continue;
    // a section can hold thousands, and each look reads them all
    if (asked.by !== by || looks >= MOST_LOOKS) return undefined;
    looks += 1;

    for (const { before, id: one } of changes)
      if (before) then.set(one, before);
      else then.delete(one);
    if (!then.has(id)) return undefined;
    if (restMark(then, id) === mark) return then;
    around = goneWith(then, id);
  }

  return undefined;
};
const MOST_LOOKS = 40;

/** a part as it is, and what goes with it, whole: a mark is for what was read */
const allOf = (blueprint: Blueprint, id: string, isWith: boolean) => {
  const line = partLine(blueprint, id);
  if (!isWith && restMark(blueprint, id) === '') return line;
  const rest = [ ...goneWith(blueprint, id) ].filter((one) => one !== id);
  if (rest.length > MOST_SAID)
    return `${ line.replace(/~\w+/u, '') }, and ${ rest.length } parts go with it: read them in the list of the blueprint first, their marks stand there`;

  return [ line, ...rest.map((one) => partLine(blueprint, one)) ].join('; with ');
};
const MOST_SAID = 12;

/** the parts an edit is about, each with the mark that came with it; what a layout moves to make room is nobody's word */
const sawsOf = (
  blueprint: Blueprint,
  asked: NewWork,
  changes: readonly Change[],
): readonly (readonly [string, ...(string | undefined)[]])[] => {
  switch (asked.does) {
    case 'change':
    case 'delete':
    case 'move':
    case 'resize':
      return [[ asked.part, asked.saw ]];
    case 'dig': {
      const marks = marksIn(asked.draw);
      const gone = changes.filter(({ after }) => !after).map(({ id }) => id);
      // what goes with a part that goes is told by that one's mark
      const along = new Set(
        gone.flatMap((id) =>
          [ ...goneWith(blueprint, id) ].filter((one) => one !== id),
        ),
      );

      return changes.flatMap(({ before, id }) =>
        before && id !== asked.part && !(gone.includes(id) && along.has(id))
          ? [ [ id, ...(marks.get(id) ?? [ undefined ]) ] as const ]
          : [],
      );
    }
    case 'free':
      return asked.part === undefined ? [] : [[ asked.part, asked.saw ]];
    case 'add':
    case 'copy':
    case 'tidy':
      return [];
    // each was held against its mark as the edit was made
    case 'several':
      return [];
    default:
      return asked satisfies never;
  }
};

const touchedBy = (
  { does }: NewWork,
  now: BlueprintPart,
  after: BlueprintPart,
): readonly string[] => {
  const fields = changedIn(now, after);

  // to make room is no word on a part
  return does === 'dig' ? fields.filter((field) => !PLACED.has(field)) : fields;
};

const nameOf = (by = 'an agent') => oneLine(by, 40);
/** the file was changed past vellum */
const HAND = 'git or a hand';

interface History {
  log:            Pick<EditLog, 'edits' | 'past'>;
  /** the part in the drawings a checkout or a hand replaced, where it stood otherwise than now */
  partsOtherThan: (
    id: string,
    now: BlueprintPart,
  ) => Promise<readonly BlueprintPart[]>;
}
