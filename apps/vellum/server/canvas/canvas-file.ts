import {
  isArrow,
  isLevel,
  isPlaced,
  kindOf,
  KINDS,
  partId,
  partShapes,
} from '../../wire/index.ts';
import type { Kind, CanvasPart as Part } from '../../wire/index.ts';

/**
 * A canvas as the text of its file: one part a line, in id order, and the
 * version as the fixed last line, so adding or taking any part, the last one
 * too, changes that line alone. No disk in here.
 */

const VERSION = 2;
/** a drawing with nothing newer in it keeps the version it had, and so its bytes */
const versionOf = (canvas: Canvas) =>
  [ ...canvas.values() ].some(
    (part) => isLevel(part) || (isPlaced(part) && part.description),
  )
    ? VERSION
    : 1;

export const textOf = (canvas: Canvas) =>
  [
    '{',
    ...[ ...canvas ]
      .toSorted(([ a ], [ b ]) => byId(a, b))
      .map(([ id, part ]) => `${ JSON.stringify(id) }: ${ jsonOf(id, part) },`),
    `"version": ${ versionOf(canvas) }`,
    '}',
    '',
  ].join('\n');

/** one part as its line has it: the same part is the same text, whoever wrote it */
export const jsonOf = (id: string, part: Part) => {
  const fields = Object.entries(partShapes[ kindOf(id) ].parse(part)).filter(
    ([ , value ]) => value !== undefined,
  );

  return JSON.stringify(
    Object.fromEntries(fields.toSorted(([ a ], [ b ]) => (a < b ? -1 : 1))),
  );
};

/** what a file holds; a broken one is named by its first wrong place */
export const readCanvas = (text: string): CanvasRead => {
  if (text.trim() === '') return { is: 'empty' };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return broken(slipIn(text, String((error as Error).message)));
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json))
    return broken('it is not a canvas');
  const { version, ...rest } = json as Record<string, unknown>;
  if (typeof version !== 'number') return broken('it has no version');
  const read = partsOf(text, rest);
  if (version > VERSION)
    return {
      // what this vellum knows no way to read may hold its parts elsewhere
      canvas:
        'canvas' in read && read.canvas.size > 0 ? read.canvas : undefined,
      is: 'newer',
      version,
    };

  return 'why' in read ? broken(read.why) : { canvas: read.canvas, is: 'good' };
};

/** the parts by the rules of our own version, or the first wrong place */
const partsOf = (
  text: string,
  rest: Readonly<Record<string, unknown>>,
): { canvas: Canvas } | { why: string } => {
  // json lets a key stand twice and keeps the last: a merge does that, and a part would be gone unseen
  const keys = keysOf(text);

  for (const [ index, { key, line }] of keys.entries()) {
    const first = keys.slice(0, index).find((other) => other.key === key);
    if (first)
      return { why: `${ key } stands twice, on lines ${ first.line } and ${ line }` };
  }

  const canvas = new Map<string, Part>();

  for (const { key, line } of keys) {
    if (key === 'version') continue;
    const where = `line ${ line }: ${ key }`;
    if (!partId.safeParse(key).success)
      return { why: `${ where } is no part id, like b4` };
    const part = partShapes[ kindOf(key) ].safeParse(rest[ key ]);
    if (!part.success) return { why: `${ where } ${ slipOf(part.error) }` };
    canvas.set(key, part.data);
  }

  // an arrow with an end that is not there is drawn by nobody and kept; a part with no section has no place at all
  for (const { key, line } of keys) {
    const part = canvas.get(key);
    const why = part && nestingSlip(canvas, key, part);
    if (why) return { why: `line ${ line }: ${ key } ${ why }` };
  }

  return { canvas };
};

/** the first place where the text is no json, said the way a person looks for it */
const slipIn = (text: string, message: string) => {
  const lines = text.split('\n');
  const marked = lines.findIndex((line) => MERGE_MARK.test(line));
  if (marked >= 0) return `line ${ marked + 1 }: a merge left its marks here`;
  // json says no place when the slip is a sign it knows; ours is one part a line
  const wrong = lines.findIndex(
    (line) =>
      line.startsWith('"') && !isJson(`{${ line.replace(/,\s*$/u, '') }}`),
  );

  return wrong >= 0 ? `line ${ wrong + 1 } is no json` : message;
};
const MERGE_MARK = /^(?:<{7}|={7}|>{7})(?: |$)/u;
const isJson = (text: string) => {
  try {
    JSON.parse(text);

    return true;
  } catch {
    return false;
  }
};

/** no drawing of anybody's, and few enough for a function that calls itself once a section */
const DEEPEST = 100;
const nestingSlip = (canvas: Canvas, id: string, part: Part) => {
  if (isArrow(part)) {
    const end = [ part.from, part.to ].find((one) => kindOf(one) === 'arrow');

    return end && `ends on ${ end }, which is an arrow`;
  }
  const around = new Set([ id ]);

  for (let at = part.in; at !== undefined;) {
    if (around.has(at)) return 'sits inside itself';
    if (around.size > DEEPEST) return `sits more than ${ DEEPEST } sections deep`;
    around.add(at);
    const section = canvas.get(at);
    if (!section) return `sits in ${ at }, which is not there`;
    at = isArrow(section) ? undefined : section.in;
  }

  return undefined;
};

/** the first thing wrong with a part, in words */
export const slipOf = ({ issues }: Slip) => {
  const [ issue ] = issues;
  const field = issue?.path.join(' ');

  return `${ field ? `${ field }: ` : '' }${ issue?.message ?? 'is no part' }`;
};

/** the keys of the outer object with their lines, doubles and all; the text is known to be json */
const keysOf = (text: string) => {
  const keys: { key: string; line: number }[] = [];
  let depth = 0;
  let line = 1;
  let last = 0;

  // strings are taken whole, so a brace or a colon in somebody's words counts for nothing
  for (const { 0: token, index } of text.matchAll(
    /"(?:[^"\\]|\\.)*"(?:\s*:)?|[[\]{}]/gu,
  )) {
    line += text.slice(last, index).split('\n').length - 1;
    last = index;
    if (token === '{' || token === '[') depth += 1;
    else if (token === '}' || token === ']') depth -= 1;
    else if (depth === 1 && token.endsWith(':'))
      keys.push({
        key: JSON.parse(token.replace(/\s*:$/u, '')) as string,
        line,
      });
  }

  return keys;
};

export const letterOf = (kind: Kind) =>
  Object.entries(KINDS).find(([ , one ]) => one === kind)?.[ 0 ] ?? '';
export const numberOf = (id: string) => Number(id.slice(1));

const byId = (a: string, b: string) =>
  a.slice(0, 1) === b.slice(0, 1) ? numberOf(a) - numberOf(b) : a < b ? -1 : 1;

/** the words of a file somebody else wrote stand in it, and an agent reads each line it gets as ours */
const broken = (why: string): CanvasRead => ({
  is:  'broken',
  why: why.replaceAll(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').slice(0, 300),
});

export type Canvas = ReadonlyMap<string, Part>;

export type CanvasRead =
  | { canvas: Canvas; is: 'good' }
  /** somebody may be writing it this moment */
  | { is: 'empty' }
  | { is: 'broken'; why: string }
  /** shown as far as it can be read, and never written */
  | { canvas: Canvas | undefined; is: 'newer'; version: number };

interface Slip {
  issues: readonly { message: string; path: readonly PropertyKey[] }[];
}
