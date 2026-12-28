import { kindOf, KINDS, partShapes } from './blueprint.ts';
import type { Kind, Part } from './blueprint.ts';

/** a part as text: its line in the file, its id, and what is wrong with one, in words */

/** one part as its line has it: the same part is the same text, whoever wrote it */
export const jsonOf = (id: string, part: Part) => {
  const fields = Object.entries(partShapes[ kindOf(id) ].parse(part)).filter(
    ([ , value ]) => value !== undefined,
  );

  return JSON.stringify(
    Object.fromEntries(fields.toSorted(([ a ], [ b ]) => (a < b ? -1 : 1))),
  );
};

export const letterOf = (kind: Kind) =>
  Object.entries(KINDS).find(([ , one ]) => one === kind)?.[ 0 ] ?? '';
export const numberOf = (id: string) => Number(id.slice(1));

/** the first thing wrong with a part, in words */
export const slipOf = ({ issues }: Slip) => {
  const [ issue ] = issues;
  const field = issue?.path.join(' ');

  return `${ field ? `${ field }: ` : '' }${ issue?.message ?? 'is no part' }`;
};

export type Blueprint = ReadonlyMap<string, Part>;

interface Slip {
  issues: readonly { message: string; path: readonly PropertyKey[] }[];
}
