import {
  changedIn,
  fieldsIn,
  isSameIn,
  partLine,
  quoted,
} from '../../layout/index.ts';
import type { Change } from '../../layout/index.ts';
import { DIMA, endsOn, isArrow, isPlaced, kindOf } from '../../wire/index.ts';
import type { Blueprint, BlueprintPart } from '../../wire/index.ts';
import type { Edit, Edits } from './edit-log.ts';

/**
 * What dima did to a drawing between two of his edits, for an agent that he calls: each part once, by what of it is not as it was.
 * One he drew and threw away again is none, nor is one whose edit he took back, and what an agent did meanwhile is not his.
 */
export const drawnBetween = (
  edits: Edits,
  {
    blueprint = new Map(),
    drawing,
  }: { blueprint?: Blueprint | undefined; drawing: number },
  { from, to }: Between,
): Drawn => {
  const his = [ ...edits.values() ].filter(
    (edit) =>
      edit.asked.by === DIMA &&
      edit.is === 'done' &&
      !edit.isOfOld &&
      (edit.drawing ?? drawing) === drawing,
  );
  const placeOf = (id: string | undefined, none: number) => {
    const at = his.findIndex((edit) => edit.asked.id === id);

    return at < 0 ? none : at;
  };
  // a call on another drawing of this name told nothing of this one
  const told = Math.max(
    -1,
    ...[ from ?? [] ].flat().map((id) => placeOf(id, -1)),
  );
  const last = placeOf(to, to === undefined ? his.length - 1 : -1);
  const some = his.slice(
    told + 1,
    // a call made on a drawing that is there no more tells nothing
    Math.max(told, last) + 1,
  );
  const touched = new Map<string, Touched>();

  for (const edit of some)
    for (const change of ownChanges(edit)) touch(touched, change);
  const parts = new Map(
    [ ...touched ].flatMap(([ id, one ]) => {
      const says = saysOf(one);

      return says === undefined ? [] : [ [ id, says ] as const ];
    }),
  );

  return {
    from:  his[ told ]?.asked.id,
    lines: linesOf(parts, touched, blueprint),
    parts: parts.size,
    // a call that finds nothing new leaves the place of the one before
    to:    some.at(-1)?.asked.id,
  };
};

/** a section he sizes by its left or top side, or draws round what is there, counts all in it from another corner, and none of that moved */
const ownChanges = ({ changes }: Edit) => {
  const sized = new Set(
    changes.flatMap(({ after, before, id }) =>
      isPlaced(before) && isPlaced(after) && !isSameIn('size', before, after)
        ? [ id ]
        : [],
    ),
  );

  /** a loose end is counted from it now, or was: he drew it, sized it or took it back */
  const isCounted = (id: string) =>
    sized.has(id) ||
    changes.some(
      (one) =>
        one.id === id && kindOf(id) === 'section' && !(one.before && one.after),
    );

  return changes.filter(
    ({ after, before }) =>
      !(
        before &&
        after &&
        isArrow(before) &&
        isArrow(after) &&
        [ ...endsOn(before), ...endsOn(after) ].some((one) => isCounted(one))
      ) &&
      !(
        isPlaced(before) &&
        isPlaced(after) &&
        after.in !== undefined &&
        sized.has(after.in) &&
        fieldsIn(before, after).every(
          (field) => field === 'at' || isSameIn(field, before, after),
        )
      ),
  );
};

const touch = (
  touched: Map<string, Touched>,
  { after, before, id }: Change,
) => {
  const one = touched.get(id) ?? { before, fields: new Map(), last: before };
  const fields =
    before && after ? changedIn(before, after) : fieldsIn(before, after);

  for (const field of fields)
    one.fields.set(field, {
      is:  valueOf(after, field),
      was: one.fields.has(field)
        ? one.fields.get(field)?.was
        : valueOf(before, field),
    });
  touched.set(id, { ...one, last: after });
};
const valueOf = (part: BlueprintPart | undefined, field: string) =>
  JSON.stringify(part?.[ field as keyof BlueprintPart ]);

/** none when all of it is as it was */
const saysOf = ({ before, fields, last }: Touched): string | undefined => {
  if (!before) return last && 'new';
  if (!last) return 'gone';
  const changed = [ ...fields ].flatMap(([ field, { is, was }]) =>
    is === was ? [] : [ SAYS[ field ] ?? 'changed' ],
  );
  const says = [ ...new Set(changed) ].filter((one) => one !== '');

  return says.length === 0 ? undefined : says.join(', ');
};
const SAYS: Readonly<Record<string, string>> = {
  at:      'moved',
  colour:  'given another colour',
  from:    'joined anew',
  in:      'moved',
  letters: 'given other letters',
  // his hand pins what it puts somewhere, and he knows of no pin
  pin:     '',
  size:    'made another size',
  text:    'reworded',
  to:      'joined anew',
};

const linesOf = (
  parts: ReadonlyMap<string, string>,
  touched: ReadonlyMap<string, Touched>,
  blueprint: Blueprint,
) => {
  const goneBy = (id: string | undefined): boolean =>
    id !== undefined && parts.get(id) === 'gone';

  return [ ...parts ].flatMap(([ id, says ]) => {
    const before = touched.get(id)?.before;
    if (says === 'gone')
      // the rest of what he threw away goes without saying
      return isPlaced(before) && goneBy(before.in)
        ? []
        : [
            {
              id,
              says: `gone: ${ id }${ before?.text ? ` ${ quoted(before.text) }` : '' }`,
            },
          ];

    return [
      {
        id,
        says: blueprint.has(id)
          ? `${ says }: ${ partLine(blueprint, id) }`
          : `${ says }, and gone since: ${ id }`,
      },
    ];
  });
};

interface Touched {
  /** before his first edit of it; none when he drew it */
  before: BlueprintPart | undefined;
  fields: Map<string, { is: string | undefined; was: string | undefined }>;
  /** after his last one; none when he threw it away */
  last:   BlueprintPart | undefined;
}

/** the edits it is told between; `from`: the last ones of the calls before, one a call */
export interface Between {
  from?: string | readonly string[] | undefined;
  to?:   string | undefined;
}

export interface Drawn {
  /** the last one told before */
  from:  string | undefined;
  /** as an agent reads them, each as it stands now */
  lines: { id: string; says: string }[];
  parts: number;
  /** the last of the edits it tells of */
  to:    string | undefined;
}
