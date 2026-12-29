import {
  isArrow,
  isLoose,
  isPlaced,
  kindOf,
  leansOn,
  letterOf,
  looseMoved,
  placeOf,
} from '../wire/index.ts';
import type { BlueprintPart, CopyEdit, Kind } from '../wire/index.ts';

/** the copies with numbers of their own: the roots first, in their order, then what stands in them, then the arrows between them */
export const namedAnew = (
  { parts, roots }: Pick<CopyEdit, 'parts' | 'roots'>,
  given: Partial<Record<Kind, number>>,
): { parts: [id: string, part: unknown][] } | { refused: string } => {
  const last = { ...given };
  const names = new Map<string, string>();
  const nameAnew = (id: string) => {
    const kind = kindOf(id);
    const number = (last[ kind ] ?? 0) + 1;
    last[ kind ] = number;
    const name = `${ letterOf(kind) }${ number }`;
    names.set(id, name);

    return name;
  };
  const made: [string, unknown][] = [];

  for (const { at, id, in: into } of roots) {
    const part = parts[ id ];
    if (!isPlaced(part) || names.has(id)) return NOT_WHOLE;
    const { in: _in, ...rest } = part;
    made.push([
      nameAnew(id),
      { ...rest, at, pin: true, ...(into !== null && { in: into }) },
    ]);
  }
  const rest = Object.entries(parts).filter(([ id ]) => !names.has(id));
  const inEach = Map.groupBy(
    rest.filter(([ , part ]) => isPlaced(part)),
    ([ , part ]) => (isPlaced(part) ? part.in : undefined),
  );

  // it grows as it goes: what stands in one that stands in a root comes too
  for (const [ id, name ] of names)
    for (const [ one, part ] of inEach.get(id) ?? [])
      made.push([ nameAnew(one), { ...part, in: name }]);

  for (const [ id, part ] of rest) {
    if (!isArrow(part)) continue;
    const nameOf = (end: string) => {
      const on = leansOn(end);
      if (!isLoose(end)) return names.get(end);
      const around = on === undefined ? undefined : names.get(on);
      if (around !== undefined) return looseMoved(end, [ 0, 0 ], around);
      const [ first ] = roots;
      const was = first && parts[ first.id ];
      // it stands beside the first of them, as it did
      if (!first || !isPlaced(was) || was.in !== on) return undefined;

      return looseMoved(
        end,
        [ first.at[ 0 ] - was.at[ 0 ], first.at[ 1 ] - was.at[ 1 ] ],
        first.in ?? undefined,
      );
    };
    const [ from, to ] = [ nameOf(part.from), nameOf(part.to) ];
    if (from === undefined || to === undefined) return NOT_WHOLE;
    made.push([ nameAnew(id), { ...part, from, to }]);
  }

  return made.length === Object.keys(parts).length
    ? { parts: made }
    : NOT_WHOLE;
};
const NOT_WHOLE = {
  refused: 'a copy needs each of its parts, and what they stand in and join',
};

/** the same spot, counted from another section's corner */
const spotIn = (
  blueprint: ReadonlyMap<string, BlueprintPart>,
  end: string,
  around: string | undefined,
) => {
  const on = leansOn(end);
  const cornerOf = (id: string | undefined) =>
    id !== undefined && blueprint.has(id) ? placeOf(blueprint, id) : [ 0, 0 ];
  const [ from, to ] = [ cornerOf(on), cornerOf(around) ];

  return looseMoved(
    end,
    [ (from[ 0 ] ?? 0) - (to[ 0 ] ?? 0), (from[ 1 ] ?? 0) - (to[ 1 ] ?? 0) ],
    around,
  );
};

/** what a copy of these takes along: all that stands in them, and the arrows between any two of all that */
export const copyOf = (
  blueprint: ReadonlyMap<string, BlueprintPart>,
  roots: readonly string[],
): Record<string, BlueprintPart> => {
  const all = new Map<string, BlueprintPart>();
  const inEach = Map.groupBy(blueprint, ([ , part ]) =>
    isPlaced(part) ? part.in : undefined,
  );

  for (const id of roots) {
    const part = blueprint.get(id);
    if (isPlaced(part)) all.set(id, part);
  }

  for (const [ id ] of all)
    for (const [ one, part ] of inEach.get(id) ?? []) all.set(one, part);

  const [ first = '' ] = roots;
  const lead = blueprint.get(first);
  const around = isPlaced(lead) ? lead.in : undefined;

  for (const [ id, part ] of blueprint) {
    if (!isArrow(part)) continue;
    const { from, to } = part;
    const isTaken = (end: string) => all.has(leansOn(end) ?? '');
    // a spot is no part, so one of the two has to say that the arrow is of these
    if (![ from, to ].some(isTaken)) continue;
    const ends = [ from, to ].map((end) =>
      isTaken(end) || !isLoose(end) ? end : spotIn(blueprint, end, around),
    );
    if (ends.every((end) => isTaken(end) || isLoose(end)))
      all.set(id, { ...part, from: ends[ 0 ] ?? from, to: ends[ 1 ] ?? to });
  }

  return Object.fromEntries(all);
};
