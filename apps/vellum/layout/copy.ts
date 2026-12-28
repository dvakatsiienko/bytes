import { isArrow, isPlaced, kindOf, letterOf } from '../wire/index.ts';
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
    const [ from, to ] = [ names.get(part.from), names.get(part.to) ];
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

  for (const [ id, part ] of blueprint)
    if (isArrow(part) && all.has(part.from) && all.has(part.to))
      all.set(id, part);

  return Object.fromEntries(all);
};
