import {
  DIMA,
  endsOn,
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  isWithin,
  jsonOf,
  kindOf,
  leansOn,
  LETTER_SIZES,
  letterOf,
  looseMoved,
  numberOf,
  oneLine,
  partId,
  partShapes,
  placeOf,
  placeSlip,
  sectionsAround,
  slipOf,
} from '../wire/index.ts';
import type {
  Blueprint,
  BlueprintEdit,
  Dug,
  Kind,
  BlueprintPart as Part,
  Placed,
} from '../wire/index.ts';
import { sayFault } from './check.ts';
import { namedAnew } from './copy.ts';
import { digParts } from './dig-parts.ts';
import { sayMost } from './draw-parts.ts';
import { besideGrown, crowdsSeen, MOST_PARTS, openSize } from './levels.ts';
import { goneWith, ownMark } from './part-line.ts';
import { closedSize, sizeFor, titleSize, titleTooLong } from './part-size.ts';
import type { Shapes, Titled } from './part-size.ts';
import { EMPTY, MARGIN, TITLE } from './place-parts.ts';
import { resizeTo, sizeWithWords } from './resize.ts';
import { isTornOnArrow } from './routes.ts';
import { takenIn } from './take-in.ts';
import { spotFor, tidyParts, tooLong } from './tidy.ts';

/**
 * One edit on a blueprint as plain functions: what it makes of the parts, with each
 * part before and after, or why it can't be. No disk and no clock in here.
 */

/** the blueprint with the edit in it; `highest` is the highest number of each kind ever given on this machine */
export const applyEdit = (
  blueprint: Blueprint,
  edit: NewWork,
  highest: Highest,
  shapes: Shapes = new Map(),
): Applied => {
  const slip = longWords(blueprint, edit) ?? strayEnd(blueprint, edit);
  if (slip !== undefined) return refused(slip);
  const made = applyOne(blueprint, edit, highest, shapes);
  // he may fill a level as far as he likes, and is told
  if ('refused' in made || edit.by === DIMA || !made.part) return made;
  const part = made.blueprint.get(made.part);
  const isMade =
    edit.does === 'change' &&
    isLevel(part) &&
    !isLevel(blueprint.get(made.part));
  const into =
    (edit.does === 'add' || edit.does === 'move') && isPlaced(part)
      ? part.in
      : undefined;
  const level = isMade ? made.part : into;
  if (level === undefined || !isLevel(made.blueprint.get(level))) return made;
  const count = heldIn(made.blueprint, level);

  return count > MOST_PARTS && (isMade || count > heldIn(blueprint, level))
    ? refused(sayMost(level, count))
    : made;
};
const heldIn = (blueprint: Blueprint, level: string) =>
  [ ...blueprint.values() ].filter((part) => isPlaced(part) && part.in === level)
    .length;

/** he alone leaves an arrow that goes nowhere yet, in the middle of a thought; an agent knows what it joins */
const strayEnd = (blueprint: Blueprint, edit: NewWork) => {
  if (edit.by === DIMA) return undefined;
  if (edit.does !== 'change' && !(edit.does === 'add' && edit.kind === 'arrow'))
    return undefined;
  const [ before, asked ] =
    edit.does === 'change'
      ? [ blueprint.get(edit.part), edit.set ]
      : [ undefined, edit.part ];
  const { from, to }: { from?: unknown; to?: unknown } = asked;
  const stray = [ from, to ].find(
    (end, index) =>
      typeof end === 'string' &&
      isLoose(end) &&
      !(before && isArrow(before) && [ before.from, before.to ][ index ] === end),
  );

  return stray === undefined
    ? undefined
    : `${ String(stray) } is no part: an arrow ends on one, and only dima leaves one that goes nowhere yet`;
};

/** a title an agent gives a section, or a word it gives an arrow, new or anew; his own hand writes what it likes, as in a box */
const longWords = (blueprint: Blueprint, edit: NewWork) => {
  if (edit.by === DIMA) return undefined;
  if (edit.does === 'add')
    return tooLongFor(edit.kind, 'it', titledBy(edit.part));
  if (edit.does !== 'change') return undefined;
  const { text } = edit.set;

  return typeof text === 'string' && text !== blueprint.get(edit.part)?.text
    ? tooLongFor(
        kindOf(edit.part),
        edit.part,
        titledBy({ ...blueprint.get(edit.part), ...edit.set }),
      )
    : undefined;
};
const tooLongFor = (kind: Kind, name: string, part: Titled) => {
  if (kind === 'section') return titleTooLong(name, part);

  return kind === 'arrow' && isTornOnArrow(part.text)
    ? sayFault({ is: 'word too long', parts: [ name ] })
    : undefined;
};

/** the words of a part as asked for, which nobody held to its rules yet */
const titledBy = (asked: { letters?: unknown; text?: unknown }): Titled => ({
  letters: LETTER_SIZES.find((one) => one === asked.letters),
  text:    typeof asked.text === 'string' ? asked.text : '',
});

const applyOne = (
  blueprint: Blueprint,
  edit: NewWork,
  highest: Highest,
  shapes: Shapes,
): Applied => {
  switch (edit.does) {
    case 'add': {
      const id = nextId(blueprint, edit.kind, highest);

      if (!partId.safeParse(id).success)
        return refused(`${ id } is past the last number a part can have`);

      if (edit.kind === 'arrow') return putPart(blueprint, id, edit.part);
      const made = putNew(blueprint, id, edit, shapes);

      return 'refused' in made || edit.kind !== 'section' || !edit.takes
        ? made
        : done(blueprint, id, [
            ...made.changes,
            ...takenIn(made.blueprint, id, edit.takes),
          ]);
    }
    case 'change': {
      const { part: id } = edit;
      const part = blueprint.get(id);
      if (!part) return missing(id);
      const set = withEnds(part, edit.set);
      const moved = [ 'at', 'in' ].find((field) => field in set);
      if (moved) return refused(`${ moved } is changed by a move`);
      const next = Object.fromEntries(
        Object.entries({ ...part, ...set }).filter(
          ([ , value ]) => value !== null,
        ),
      );
      // another screen has another page, and so another shape
      const { screen } = set;
      const sized =
        typeof screen === 'string' &&
        shapes.has(screen) &&
        !('size' in set) &&
        isPlaced(part) &&
        sizeFor('screen', { screen, text: String(next.text ?? '') }, shapes);

      const isGrown =
        (edit.was !== undefined && 'text' in set) ||
        'letters' in set ||
        (edit.by === DIMA && 'look' in set);
      const grown =
        isGrown && !('size' in set)
          ? sizeWithWords(blueprint, id, part, {
              ...titledBy(next),
              ...('look' in set && { look: next.look }),
            } as Titled)
          : undefined;

      const made = putPart(blueprint, id, {
        ...next,
        ...(sized && 'size' in sized ? { size: sized.size } : {}),
        // words he typed over others, or letters of another size: the part grows from the size it has here, whoever gave it that
        ...(grown && { size: grown }),
        ...('level' in set &&
        (next.level === true) !== isLevel(part) &&
        !('size' in set) &&
        isPlaced(part)
          ? { size: sizeAsLevel(blueprint, id, next) }
          : {}),
      });
      if ('refused' in made || !isLevel(part)) return made;
      const after = made.blueprint.get(id);
      if (!isPlaced(after) || isLevel(after)) return made;

      // it shows all it holds from now on, so what stands beside it stands aside in the file too
      const beside = besideGrown(blueprint, id, after.size);
      if ('refused' in beside) return beside;

      return done(blueprint, id, [
        ...made.changes,
        ...changesTo(blueprint, beside.moved).filter((one) => one.id !== id),
      ]);
    }
    case 'move': {
      const { at, part: id } = edit;
      const part = blueprint.get(id);
      if (!part) return missing(id);
      if (!isPlaced(part))
        return refused(`${ id } is an arrow: it goes where its ends go`);
      const into = edit.in === undefined ? part.in : (edit.in ?? undefined);
      if (into !== undefined && !blueprint.has(into)) return missing(into);
      if (into !== undefined && (into === id || isWithin(blueprint, into, id)))
        return refused(`${ id } cannot sit inside itself`);
      const [ x, y ] = placeOf(blueprint, id);
      const [ left, top ] =
        into === undefined ? [ 0, 0 ] : placeOf(blueprint, into);
      const { in: _from, pin: _pin, ...rest } = part;

      const moved = putPart(blueprint, id, {
        ...rest,
        at: at ?? [ x - left, y - top ],
        // told only its section, nobody said where: a pin it had was for its old one
        ...(at ? { pin: true } : {}),
        ...(into === undefined ? {} : { in: into }),
      });

      // his own hand puts it where he likes, and the check tells an agent what lies on what
      const held =
        at && edit.by === DIMA ? moved : unlessOnAnother(blueprint, moved);
      if (at || 'refused' in moved) return held;
      const isFirst =
        into !== undefined && into !== part.in && heldIn(blueprint, into) === 0;
      // without levels one may stand beside its section, but the first in an empty one goes in
      const isShown = !isFirst && ![ ...blueprint.values() ].some(isLevel);
      if (!('refused' in held) && (isShown || !sticksOut(moved.blueprint, id)))
        return held;

      // nobody said where, and there it would lie on another or beside its section: the next free spot
      const spot = unlessOnAnother(
        blueprint,
        withRoom(
          blueprint,
          putPart(blueprint, id, {
            ...rest,
            at: spotFor(
              new Map([ ...blueprint ].filter(([ one ]) => one !== id)),
              into,
              part.size,
              kindOf(id) === 'section',
            ),
            ...(into === undefined ? {} : { in: into }),
          }),
          isFirst ? into : undefined,
        ),
      );

      return 'refused' in spot
        ? refused(`${ spot.refused }: say where, as x,y`)
        : spot;
    }
    case 'resize': {
      const { part: id, side } = edit;
      const part = blueprint.get(id);
      if (!part) return missing(id);
      if (!isPlaced(part)) return refused(`${ id } is an arrow: it has no size`);
      if (isLevel(part))
        return refused(
          `${ id } is a level: closed it is as large as its title, open as what it holds`,
        );
      const made = resizeTo(blueprint, id, { ...edit, isByHand: true }, shapes);
      // the page of a screen is not known everywhere: whoever asks has kept its shape
      const size =
        made && 'screen' in part && !shapes.has(part.screen)
          ? edit.size
          : (made?.size ?? part.size);
      const at: [number, number] = [
        part.at[ 0 ] + (side.includes('w') ? part.size[ 0 ] - size[ 0 ] : 0),
        part.at[ 1 ] + (side.includes('n') ? part.size[ 1 ] - size[ 1 ] : 0),
      ];

      return done(
        blueprint,
        id,
        sizedTo(blueprint, id, { ...part, at, pin: true, size }),
      );
    }
    case 'delete': {
      if (!blueprint.has(edit.part)) return missing(edit.part);

      return done(
        blueprint,
        edit.part,
        [ ...goneWith(blueprint, edit.part) ].map((id) => {
          const before = blueprint.get(id);
          const lost =
            before && isArrow(before)
              ? endsOn(before).filter((end) => !blueprint.has(end))
              : [];

          return { before, id, ...(lost.length > 0 ? { lost } : {}) };
        }),
      );
    }
    case 'several': {
      const [ other ] =
        Object.entries(edit.saw).find(([ id, saw ]) => {
          const now = blueprint.get(id);

          return !now || ownMark(id, now) !== saw;
        }) ?? [];
      if (other !== undefined) {
        const now = blueprint.get(other);

        return refused(
          `${ now ? nameWithWords(other, now) : other } was ${ now ? 'changed' : 'deleted' } since, so all of them stay as they were`,
        );
      }
      const all = new Map<string, Change>();
      let next = blueprint;

      for (const one of edit.edits) {
        // it went with another one of them
        if (one.does === 'delete' && !next.has(one.part)) continue;
        const made = applyOne(
          next,
          { ...one, by: edit.by, id: edit.id },
          highest,
          shapes,
        );
        if ('refused' in made) return made;
        next = made.blueprint;

        for (const change of made.changes) {
          const first = all.get(change.id);
          all.set(
            change.id,
            first ? { ...change, before: first.before } : change,
          );
        }
      }

      return done(blueprint, undefined, [ ...all.values() ]);
    }
    case 'copy': {
      const all = namedAnew(edit, everGiven(blueprint, highest));
      if ('refused' in all) return all;
      const next = new Map(blueprint);

      for (const [ id, asked ] of all.parts) {
        const read = readPart(next, id, asked);
        if ('refused' in read) return read;
        next.set(id, read.part);
      }

      return done(
        blueprint,
        undefined,
        all.parts.map(([ id ]) => ({ after: next.get(id), id })),
      );
    }
    case 'tidy': {
      const { part: section } = edit;
      if (section !== undefined && !blueprint.has(section))
        return missing(section);
      const made = tidyParts(blueprint, section, shapes);
      if ('refused' in made) return made;

      return done(
        blueprint,
        section,
        [ ...blueprint ].flatMap(([ id, before ]) => {
          const after = made.blueprint.get(id);

          return !after || jsonOf(id, after) === jsonOf(id, before)
            ? []
            : [{ after, before, id }];
        }),
      );
    }
    case 'dig': {
      const dug = digParts(
        blueprint,
        edit.part,
        edit.draw,
        everGiven(blueprint, highest),
        shapes,
      );
      if ('refused' in dug) return dug;
      const { left, made } = dug;

      return {
        ...done(
          blueprint,
          edit.part,
          [ ...new Set([ ...blueprint.keys(), ...dug.blueprint.keys() ]) ].flatMap(
            (id) => {
              const [ before, after ] = [
                blueprint.get(id),
                dug.blueprint.get(id),
              ];
              const isSame =
                before && after && jsonOf(id, before) === jsonOf(id, after);

              return isSame ? [] : [{ after, before, id }];
            },
          ),
        ),
        dug: { left, made },
      };
    }
    case 'free': {
      if (edit.part !== undefined && !blueprint.has(edit.part))
        return missing(edit.part);

      return done(
        blueprint,
        edit.part,
        [ ...blueprint ].flatMap(([ id, before ]) => {
          const after = (edit.part ?? id) === id ? freed(before) : undefined;

          return after ? [{ after, before, id }] : [];
        }),
      );
    }
    default:
      return edit satisfies never;
  }
};

/** without the places a hand gave it; none when it has none */
const freed = (part: Part): Part | undefined => {
  if (isArrow(part)) {
    const { fromAt, toAt, ...rest } = part;

    return fromAt || toAt ? rest : undefined;
  }
  const { pin, ...rest } = part;

  return pin ? rest : undefined;
};

/** an end on another part leaves the place it had on the old one, unless a new one is said */
const withEnds = (part: Part, set: Readonly<Record<string, unknown>>) => {
  if (!isArrow(part)) return set;
  const isElsewhere = (end: 'from' | 'to') =>
    end in set && set[ end ] !== part[ end ] && !(`${ end }At` in set);

  return {
    ...set,
    ...(isElsewhere('from') ? { fromAt: null } : {}),
    ...(isElsewhere('to') ? { toAt: null } : {}),
  };
};

/** takes back all that one edit did and leaves what others did to the same parts since, or says what stands in its way */
export const applyUndo = (
  blueprint: Blueprint,
  part: string | undefined,
  all: readonly Change[],
  /** the parts that came or got another place after that edit, each as it stood then */
  since: ReadonlyMap<string, Part | undefined> = new Map(),
  /** that edit took one back itself: all of it goes, or nothing */
  isUndo = false,
  /** the parts that another hand gave their place since: they stay where they are, and so does what they stand in */
  byHand: ReadonlySet<string> = new Set(),
): Applied => {
  const sized = all.find(({ isResize }) => isResize);
  if (sized)
    return byHand.has(sized.id)
      ? refused(`${ sized.id } was changed since`)
      : undoResize(blueprint, sized, since);
  const left = isUndo
    ? { taken: all }
    : withoutRoom(blueprint, part, all, since);
  if ('refused' in left) return { ...left, isInWay: true };
  const { taken } = left;
  const inHand = handIn(blueprint, taken, byHand);
  if (inHand !== undefined) return refused(`${ inHand } was changed since`);

  for (const { after, id } of taken) {
    const now = blueprint.get(id);
    if (!after && now) return refused(`${ id } is there already`);
    if (after && !now) return refused(`${ id } is gone since`);
  }
  const back = new Map<string, Part>();

  for (const { after, before, id } of taken) {
    const now = blueprint.get(id);
    // one that comes goes whole, and so does one that came: all of it has to be as it was left
    const changed =
      before && after ? changedIn(before, after) : fieldsIn(now, after);
    // a pin that comes back holds the place it was given for, and a tidy may have moved the part since
    const fields =
      isPinned(before) && after && !isPinned(after)
        ? [ ...new Set([ ...changed, 'at', 'in' ]) ]
        : changed;
    // pinned where it stands since then: a place given by hand is never overruled
    if (fields.includes('at') && isPinned(now) && after && !isPinned(after))
      return refused(`${ id } was changed since`);
    if (now && after && fields.some((field) => !isSameIn(field, now, after)))
      return refused(`${ id } was changed since`);
    if (before)
      back.set(
        id,
        now
          ? ({
              ...now,
              ...Object.fromEntries(
                fields.map((field) => [ field, fieldOf(before, field) ]),
              ),
            } as Part)
          : before,
      );
  }
  // an end that was gone before the delete too: the arrow stood that way, and may again
  const wasLost = new Set(taken.flatMap(({ lost = [] }) => lost));
  const next = new Map([ ...blueprint, ...back ]);
  const gone = new Set(taken.flatMap(({ before, id }) => (before ? [] : [ id ])));

  for (const [ id, one ] of next) {
    if (gone.has(id)) continue;
    const needs = isArrow(one) ? endsOn(one) : [ one.in ];
    const lost = needs.find((need) => need !== undefined && gone.has(need));
    if (lost)
      return refused(
        `${ id } ${ isArrow(one) ? 'ends on' : 'sits in' } ${ lost }, which would go: delete ${ id } first`,
      );
  }

  for (const [ id, one ] of back) {
    if (isArrow(one) && one.from === one.to)
      return refused(`${ id } would run from ${ one.from } to itself`);
    const now = blueprint.get(id);
    const needs = isArrow(one) ? endsOn(one) : [ one.in ];
    const lost = needs.find(
      (need) =>
        need !== undefined &&
        !next.has(need) &&
        !wasLost.has(need) &&
        // it runs there now too
        !(now && isArrow(now) && endsOn(now).includes(need)),
    );
    if (lost) return refused(`${ lost } is gone, and ${ id } needs it`);
  }
  if (isUndo)
    for (const [ id, one ] of back) {
      const now = blueprint.get(id);
      if (
        isPlaced(one) &&
        one.in !== undefined &&
        !(isPlaced(now) && now.in === one.in) &&
        since.has(one.in) &&
        !isAsLarge(next.get(one.in), since.get(one.in)) &&
        sticksOut(next, id)
      )
        return refused(`${ one.in } is too small for ${ id } since`);
    }
  const given = roomBack(blueprint, next, back, since);
  if ('refused' in given) return { ...given, isInWay: true };
  const { room } = given;
  const made = new Set(taken.map(({ id }) => id));
  const aside = [ ...room ].flatMap(([ id, after ]) => {
    const before = blueprint.get(id);

    return made.has(id) || before === after ? [] : [{ after, before, id }];
  });
  const pushed = handIn(blueprint, aside, byHand);
  if (pushed !== undefined)
    return { ...refused(`${ pushed } was put in its way since`), isInWay: true };

  return done(blueprint, part, [
    ...taken.map(({ id, lost }) => ({
      after:  room.get(id) ?? back.get(id),
      before: blueprint.get(id),
      id,
      ...(lost ? { lost } : {}),
    })),
    ...aside,
  ]);
};

/** one of these by hand that would get another place with this, itself or by a section round it */
const handIn = (
  blueprint: Blueprint,
  all: readonly Change[],
  byHand: ReadonlySet<string>,
) => {
  const isOther = (id: string, fields: readonly string[]) =>
    all.some(
      ({ after, before, id: its }) =>
        its === id &&
        (!before ||
          !after ||
          changedIn(before, after).some((field) => fields.includes(field))),
    );

  return [ ...byHand ].find((id) => {
    if (!blueprint.has(id)) return false;
    if (isOther(id, [ 'at', 'pin', 'size' ])) return true;

    // a section that is only larger or smaller leaves all in it where it stands
    return sectionsAround(blueprint, id).some((one) => isOther(one, [ 'at' ]));
  });
};

/**
 * The first part of an empty section may have made it larger and moved what stands beside it. That goes back with the part, all of
 * it or nothing: once another part counts on any of it, one of those stands otherwise or something else took a place of theirs, the
 * room stays; and a part that was moved in stays with it when its old place is a part of that room now.
 */
const withoutRoom = (
  blueprint: Blueprint,
  part: string | undefined,
  all: readonly Change[],
  since: ReadonlyMap<string, unknown>,
): { refused: string } | { taken: readonly Change[] } => {
  const first = all.find(({ id }) => id === part);
  if (!first || !isPlaced(first.after)) return { taken: all };
  const { in: section } = first.after;
  const isFrom = isPlaced(first.before) ? first.before.in : undefined;
  if (
    section === undefined ||
    section === isFrom ||
    !all.some(({ id }) => id === section)
  )
    return { taken: all };
  const placed = [ ...blueprint ].flatMap(([ id, one ]) =>
    isPlaced(one) && id !== part ? [ [ id, one ] as const ] : [],
  );
  const outFrom = (id: string | undefined): string[] => {
    const one = id === undefined ? undefined : blueprint.get(id);

    return id !== undefined && isPlaced(one) ? [ id, ...outFrom(one.in) ] : [];
  };
  const round = new Set(outFrom(section));
  const withNew = new Set(
    [ ...since.keys() ].flatMap((id) => outFrom(id).slice(1)),
  );
  const isCounted = all.some(({ after, before, id }) => {
    if (id === part) return false;
    const now = blueprint.get(id);
    if (!isPlaced(now) || !isPlaced(before) || !isPlaced(after)) return true;

    return (
      changedIn(before, after).some((field) => !isSameIn(field, now, after)) ||
      placed.some(
        ([ other, one ]) =>
          since.has(other) &&
          one.in === before.in &&
          one.at.every(
            (from, axis) =>
              from < (before.at[ axis ] ?? 0) + (before.size[ axis ] ?? 0) &&
              (before.at[ axis ] ?? 0) < from + (one.size[ axis ] ?? 0),
          ),
      ) ||
      // what came into one that grew may use its room; one that was pushed takes along all it holds
      (round.has(id)
        ? placed.some(
            ([ other, one ]) =>
              since.has(other) &&
              one.in === id &&
              one.at.some(
                (from, axis) =>
                  from + (one.size[ axis ] ?? 0) > (before.size[ axis ] ?? 0),
              ),
          )
        : withNew.has(id))
    );
  });
  if (!isCounted && !placed.some(([ , one ]) => one.in === section))
    return { taken: all };
  const { before: was, id: moved } = first;
  const inWay = placed.find(
    ([ id, one ]) =>
      isPlaced(was) &&
      one.in === was.in &&
      all.some((change) => change.id === id) &&
      one.at.every(
        (from, axis) =>
          from < (was.at[ axis ] ?? 0) + (was.size[ axis ] ?? 0) &&
          (was.at[ axis ] ?? 0) < from + (one.size[ axis ] ?? 0),
      ),
  );

  return inWay
    ? {
        refused: `${ inWay[ 0 ] } made room for ${ moved } and lies on its old place`,
      }
    : { taken: [ first ] };
};

/** a part in its new size, and what stands in it where it stood: its place is told from a corner that may have moved */
const sizedTo = (blueprint: Blueprint, id: string, after: Placed): Change[] => {
  const before = blueprint.get(id) as Placed;
  const moved = ([ 0, 1 ] as const).map(
    (axis) => before.at[ axis ] - after.at[ axis ],
  ) as [number, number];

  return [
    { after, before, id, isResize: true },
    ...(moved[ 0 ] === 0 && moved[ 1 ] === 0
      ? []
      : [ ...blueprint ].flatMap(([ one, part ]): Change[] => {
          if (isPlaced(part))
            return part.in === id
              ? [
                  {
                    after: {
                      ...part,
                      at: [ part.at[ 0 ] + moved[ 0 ], part.at[ 1 ] + moved[ 1 ] ],
                    },
                    before: part,
                    id:     one,
                  },
                ]
              : [];
          const [ from, to ] = [ part.from, part.to ].map((end) =>
            isLoose(end) && leansOn(end) === id
              ? looseMoved(end, moved, id)
              : end,
          ) as [string, string];

          return from === part.from && to === part.to
            ? []
            : [{ after: { ...part, from, to }, before: part, id: one }];
        })),
  ];
};

/** how far the corner of a section went out, by its left or its top: what is counted from it, and stands still, is so much further in */
export const cornerBy = ({
  after,
  before,
  id,
  isResize,
}: Change): [number, number] | undefined => {
  if (
    !isResize ||
    kindOf(id) !== 'section' ||
    !isPlaced(before) ||
    !isPlaced(after)
  )
    return undefined;
  const [ x, y ] = [ before.at[ 0 ] - after.at[ 0 ], before.at[ 1 ] - after.at[ 1 ] ];

  return x === 0 && y === 0 ? undefined : [ x, y ];
};

/** its old size and corner; what stands in it now stays where it is, whoever put it there, and what came since keeps its room */
const undoResize = (
  blueprint: Blueprint,
  { after, before, id }: Change,
  since: ReadonlyMap<string, unknown>,
): Applied => {
  const now = blueprint.get(id);
  if (!isPlaced(now)) return refused(`${ id } is gone since`);
  if (!isPlaced(before) || !isPlaced(after)) return missing(id);
  const fields = changedIn(before, after);
  if (fields.some((field) => !isSameIn(field, now, after)))
    return refused(`${ id } was changed since`);
  const back = {
    ...now,
    ...Object.fromEntries(
      fields.map((field) => [ field, fieldOf(before, field) ]),
    ),
  } as Placed;
  const at: [number, number] = [ ...back.at ];
  const size: [number, number] = [ ...back.size ];
  const came = [ ...blueprint ].flatMap(([ one, part ]) =>
    isPlaced(part) && part.in === id && since.has(one) ? [ part ] : [],
  );

  for (const axis of [ 0, 1 ] as const) {
    const far = now.at[ axis ] - at[ axis ];
    const from = Math.min(0, ...came.map((part) => part.at[ axis ] + far));
    const more = from < 0 ? (axis === 0 ? MARGIN : TITLE) - from : 0;
    at[ axis ] -= more;
    size[ axis ] += more;
    const to = Math.max(
      0,
      ...came.map((part) => part.at[ axis ] + part.size[ axis ] + far + more),
    );
    if (to > size[ axis ]) size[ axis ] = to + MARGIN;
  }

  return done(blueprint, id, sizedTo(blueprint, id, { ...back, at, size }));
};

const isPinned = (part: Part | undefined) =>
  isPlaced(part) && part.pin === true;

/**
 * A level that is a plain section again shows all it holds. What came into it since, or to its side while it was a small tile,
 * gets room as it does when somebody makes it plain; with nothing new there it stands as it stood.
 */
const roomBack = (
  blueprint: Blueprint,
  next: Blueprint,
  back: Blueprint,
  since: ReadonlyMap<string, unknown>,
): { refused: string } | { room: ReadonlyMap<string, Part> } => {
  const room = new Map<string, Part>();

  for (const [ id, one ] of back) {
    if (!isPlaced(one) || isLevel(one) || !isLevel(blueprint.get(id))) continue;
    const {
      at: [ x, y ],
      in: around,
      size: [ wide, high ],
    } = one;
    const all = [ ...next ].flatMap(([ other, part ]) =>
      isPlaced(part) && other !== id && since.has(other) ? [ part ] : [],
    );
    const isFull = all.some(
      ({ at, in: section, size }) =>
        section === id && (at[ 0 ] + size[ 0 ] > wide || at[ 1 ] + size[ 1 ] > high),
    );
    const isOnAnother = all.some(
      ({ at, in: section, size }) =>
        section === around &&
        at[ 0 ] < x + wide &&
        x < at[ 0 ] + size[ 0 ] &&
        at[ 1 ] < y + high &&
        y < at[ 1 ] + size[ 1 ],
    );
    if (!isFull && !isOnAnother) continue;
    const [ w, h ] = isFull ? sizeAsPlain(blueprint, id, one) : [ 0, 0 ];
    const size: [number, number] = [ Math.max(w, wide), Math.max(h, high) ];

    const beside = besideGrown(blueprint, id, size);
    if ('refused' in beside) return beside;

    for (const [ other, moved ] of beside.moved) room.set(other, moved);
    room.set(id, { ...one, size });
  }

  return { room };
};

/** a place is told by its section too, and the end of an arrow by its part: such two go together */
const TOGETHER = [
  [ 'at', 'in' ],
  [ 'from', 'fromAt' ],
  [ 'to', 'toAt' ],
] as const;
/** the fields one state of a part has otherwise than the other */
export const changedIn = (before: Part, after: Part): readonly string[] => {
  const fields = fieldsIn(before, after).filter(
    (field) => !isSameIn(field, before, after),
  );

  return [
    ...new Set([
      ...fields,
      ...TOGETHER.filter((two) =>
        two.some((field) => fields.includes(field)),
      ).flat(),
    ]),
  ];
};
export const fieldsIn = (...parts: readonly (Part | undefined)[]) => [
  ...new Set(parts.flatMap((part) => Object.keys(part ?? {}))),
];
const fieldOf = (part: Part, field: string): unknown =>
  Object.hasOwn(part, field) ? part[ field as keyof Part ] : undefined;
export const isSameIn = (field: string, one: Part, other: Part) =>
  JSON.stringify(fieldOf(one, field)) === JSON.stringify(fieldOf(other, field));

/** every part the edit was about stands as it left it, so it is in the file */
export const isIn = (blueprint: Blueprint, changes: readonly Change[]) =>
  changes.every(({ after, id }) => {
    const now = blueprint.get(id);

    return after && now
      ? jsonOf(id, now) === jsonOf(id, after)
      : after === undefined && now === undefined;
  });

/** the arrows with an end that is not there: in the file, and in no drawing */
export const looseArrows = (blueprint: Blueprint) =>
  [ ...blueprint ].flatMap(([ id, part ]) => {
    const lost =
      isArrow(part) && endsOn(part).find((end) => !blueprint.has(end));

    return lost ? [{ id, lost }] : [];
  });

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

/**
 * Which of the drawings that had this name one is, from 0: git can bring an old one back at any time. A new one's numbers
 * are all above the ones before it, so a part with a lower one tells; one with no parts is the newest.
 */
export const drawingOf = (
  blueprint: Blueprint,
  drawnAbove: readonly Highest[],
) => {
  const next = drawnAbove.findIndex((above) =>
    [ ...blueprint.keys() ].some(
      (id) => numberOf(id) <= (above[ kindOf(id) ] ?? 0),
    ),
  );

  return next < 0 ? drawnAbove.length : next;
};

/** the id a new part gets */
export const nextId = (blueprint: Blueprint, kind: Kind, highest: Highest) =>
  `${ letterOf(kind) }${ nextNumber(blueprint, kind, highest) }`;
/** never one that was given before, also when its part is gone; an arrow in the file can still name one that is */
const nextNumber = (blueprint: Blueprint, kind: Kind, highest: Highest) =>
  1 + (everGiven(blueprint, highest)[ kind ] ?? 0);
const everGiven = (blueprint: Blueprint, highest: Highest) =>
  highestOf(
    [ ...blueprint ].flatMap(([ id, part ]) =>
      isArrow(part) ? [ id, ...endsOn(part) ] : [ id ],
    ),
    highest,
  );

/** a new part with a place is pinned there; one without gets a spot, and a size by its words */
const putNew = (
  blueprint: Blueprint,
  id: string,
  {
    by,
    kind,
    part,
  }: Pick<NewWork, 'by'> & {
    kind: Exclude<Kind, 'arrow'>;
    part: Omit<Placed, 'at' | 'size'> & Unplaced;
  },
  shapes: Shapes,
): Applied => {
  const { at, in: section } = part;
  const title = titledBy(part);
  if (section !== undefined && !blueprint.has(section)) return missing(section);
  let { size } = part;
  if (!size) {
    const sized =
      kind === 'section'
        ? {
            size:
              'level' in part && part.level
                ? closedSize(title)
                : roomFor(title),
          }
        : sizeFor(kind, part, shapes);
    if ('lines' in sized) return refused(tooLong('it', kind, sized.lines));
    ({ size } = sized);
  }

  // a tile has nothing in it yet, so it is drawn round nothing
  const isAround = kind === 'section' && !('level' in part && part.level);
  const made = putPart(blueprint, id, {
    ...part,
    at: at ?? spotFor(blueprint, section, size, kind === 'section'),
    ...(at ? { pin: true } : {}),
    size,
  });

  if (!at) return withRoom(blueprint, made, section);

  // his own hand draws it where he likes
  return by === DIMA
    ? made
    : unlessOnAnother(blueprint, made, isAround ? id : undefined);
};

/** an empty section may be smaller than its first part: it grows round that one, and what stands beside it moves aside */
const withRoom = (
  blueprint: Blueprint,
  made: Applied,
  section: string | undefined,
): Applied => {
  const around = section === undefined ? undefined : blueprint.get(section);
  if (
    'refused' in made ||
    made.part === undefined ||
    section === undefined ||
    !isPlaced(around) ||
    isLevel(around) ||
    heldIn(blueprint, section) > 0
  )
    return made;
  const [ wide, high ] = openSize(made.blueprint, section, around);
  const [ w, h ] = around.size;
  if (wide <= w && high <= h) return made;
  // a part that comes from beside it stands there no more
  const beside = besideGrown(made.blueprint, section, [
    Math.max(w, wide),
    Math.max(h, high),
  ]);
  if ('refused' in beside) return beside;

  return done(blueprint, made.part, [
    ...made.changes,
    ...changesTo(made.blueprint, beside.moved),
  ]);
};
const changesTo = (blueprint: Blueprint, moved: ReadonlyMap<string, Part>) =>
  [ ...moved ].flatMap(([ id, after ]): Change[] => {
    const before = blueprint.get(id);

    return before === after ? [] : [{ after, before, id }];
  });
/** a section that begins to open and close is a tile from then on; one that stops has room for all it holds */
const sizeAsLevel = (
  blueprint: Blueprint,
  id: string,
  next: Readonly<Record<string, unknown>>,
) => {
  const title = titledBy(next);

  return next.level === true
    ? closedSize(title)
    : sizeAsPlain(blueprint, id, title);
};
const sizeAsPlain = (
  blueprint: Blueprint,
  id: string,
  title: Titled,
): [number, number] => {
  const [ wide, high ] = openSize(blueprint, id, title);
  const [ least, low ] = roomFor(title);

  return [ Math.max(wide, least), Math.max(high, low) ];
};

/**
 * With levels a part stands aside in the window, and in the file it does not. So what a place of one's own lays on another,
 * closed or open, would show only later: that one is refused by name.
 */
const unlessOnAnother = (
  blueprint: Blueprint,
  moved: Applied,
  /** a section drawn round parts that are there, which move into it next */
  around?: string,
): Applied => {
  if ('refused' in moved || ![ ...moved.blueprint.values() ].some(isLevel))
    return moved;
  const before = new Set(crowdsSeen(blueprint).map((one) => sayFault(one)));
  const fault = crowdsSeen(moved.blueprint).find(
    (one) =>
      !before.has(sayFault(one)) &&
      !(one.is === 'on a section' && one.parts[ 1 ] === around),
  );

  return fault ? refused(`there ${ sayFault(fault) }`) : moved;
};

/** as large as it was then, or larger */
const isAsLarge = (now: Part | undefined, then: Part | undefined) =>
  isPlaced(now) &&
  isPlaced(then) &&
  now.size.every((far, index) => far >= (then.size[ index ] ?? 0));

/** it stands beside what it sits in, or over its edge */
const sticksOut = (blueprint: Blueprint, id: string) => {
  const part = blueprint.get(id);
  const around = isPlaced(part) && part.in ? blueprint.get(part.in) : undefined;
  if (!isPlaced(part) || !isPlaced(around)) return false;
  const [[ x, y ], [ w, h ]] = [ part.at, part.size ];

  return (
    x < 0 ||
    y < 0 ||
    // a level is as large as what it holds
    (!isLevel(around) && (x + w > around.size[ 0 ] || y + h > around.size[ 1 ]))
  );
};

/** a new section has room for a first part */
export const roomFor = (title: Titled): [number, number] => [
  Math.max(titleSize(title)[ 0 ], EMPTY[ 0 ]),
  EMPTY[ 1 ],
];

/** one part new or changed; what it leans on has to be there */
const putPart = (blueprint: Blueprint, id: string, asked: unknown): Applied => {
  const read = readPart(blueprint, id, asked);

  return 'refused' in read
    ? read
    : done(blueprint, id, [
        { after: read.part, before: blueprint.get(id), id },
      ]);
};

/** a part as asked for, held to its rules in this drawing */
const readPart = (
  blueprint: Blueprint,
  id: string,
  asked: unknown,
): { part: Part } | { refused: string } => {
  const read = partShapes[ kindOf(id) ].safeParse(asked);
  if (!read.success) return refused(`${ id } ${ slipOf(read.error) }`);
  const part: Part = read.data;
  const before = blueprint.get(id);
  if (isArrow(part)) {
    const old = before && isArrow(before) ? [ before.from, before.to ] : [];

    for (const [ index, end ] of [ part.from, part.to ].entries()) {
      if (kindOf(end) === 'arrow')
        return refused(`${ end } is an arrow, and an arrow ends on a part`);
      // one that lost its end earlier may still get other words
      const on = leansOn(end);
      if (on !== undefined && !blueprint.has(on) && old[ index ] !== end)
        return missing(on);
    }
    const slip = placeSlip(part);
    if (slip) return refused(`${ id } ${ slip }`);
    if (part.from === part.to)
      return refused(`an arrow from ${ part.from } to itself shows nothing`);
  } else if (part.in !== undefined && !blueprint.has(part.in))
    return missing(part.in);

  return { part };
};

const done = (
  blueprint: Blueprint,
  part: string | undefined,
  changes: readonly Change[],
): Done => {
  const next = new Map(blueprint);

  for (const { after, id } of changes)
    if (after) next.set(id, after);
    else next.delete(id);

  // one that did nothing is about nothing
  return {
    blueprint: next,
    changes,
    part:      changes.length > 0 ? part : undefined,
  };
};

const refused = (why: string) => ({ refused: why });
const nameWithWords = (id: string, { text }: Part) =>
  text ? `${ id } «${ oneLine(text, 40) }»` : id;
const missing = (id: string) => refused(`there is no ${ id }`);

interface Unplaced {
  at?:   [number, number] | undefined;
  size?: [number, number] | undefined;
}

/** an edit that makes something, and takes back none */
export type NewWork = Exclude<BlueprintEdit, { does: 'redo' | 'undo' }>;

export type Highest = Partial<Record<Kind, number>>;

/** one part as an edit found it and left it; none before is a new one, none after a deleted one */
export interface Change {
  after?:    Part | undefined;
  before?:   Part | undefined;
  id:        string;
  /** he gave it another size: what stands in it came along with its corner, and goes back with it */
  isResize?: true | undefined;
  /** the ends of a deleted arrow that were not there any more */
  lost?:     readonly string[] | undefined;
}

export type Applied =
  | Done
  | {
      refused:  string;
      /** a part a hand placed stands in its way: with that one free the same undo is done, so no other takes its turn */
      isInWay?: true;
    };

interface Done {
  blueprint: Blueprint;
  changes:   readonly Change[];
  /** what a dig made of the names of its file */
  dug?:      Dug | undefined;
  /** the part it was asked for; none is the whole blueprint */
  part?:     string | undefined;
}
