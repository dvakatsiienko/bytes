import {
  inOurNames,
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  jsonOf,
  kindOf,
  numberOf,
  oneLine,
  partId,
  partShapes,
  placeSlip,
  slipOf,
  stringEnd,
} from '../../wire/index.ts';
import type { Blueprint, BlueprintPart as Part } from '../../wire/index.ts';
import { slipIn } from '../json-slip.ts';

/**
 * A blueprint as the text of its file: one part a line, in id order, and the
 * version as the fixed last line, so adding or taking any part, the last one
 * too, changes that line alone. No disk in here.
 */

const VERSION = 5;
/** a drawing with nothing newer in it keeps the version it had, and so its bytes */
const versionOf = (blueprint: Blueprint) => {
  const parts = [ ...blueprint.values() ];
  if (
    parts.some(
      (part) => isArrow(part) && (isLoose(part.from) || isLoose(part.to)),
    )
  )
    return VERSION;
  if (
    parts.some(
      (part) =>
        ('colour' in part && part.colour) ||
        ('letters' in part && part.letters),
    )
  )
    return 4;
  if (parts.some((part) => isArrow(part) && (part.fromAt || part.toAt)))
    return 3;

  return parts.some(
    (part) => isLevel(part) || (isPlaced(part) && part.description),
  )
    ? 2
    : 1;
};

export const textOf = (blueprint: Blueprint) =>
  [
    '{',
    ...[ ...blueprint ]
      .toSorted(([ a ], [ b ]) => byId(a, b))
      .map(([ id, part ]) => `${ JSON.stringify(id) }: ${ jsonOf(id, part) },`),
    `"version": ${ versionOf(blueprint) }`,
    '}',
    '',
  ].join('\n');

/** what a file holds; a broken one is named by its first wrong place */
export const readBlueprint = (written: string): BlueprintRead => {
  const text = inOurNames(written);
  if (text.trim() === '') return { is: 'empty' };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return broken(slipIn(text, error, wrongPart) ?? 'it is no json');
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json))
    return broken('it is not a blueprint');
  const { version, ...rest } = json as Record<string, unknown>;
  if (typeof version !== 'number') return broken('it has no version');
  const read = partsOf(text, rest);
  if (version > VERSION)
    return {
      // what this vellum knows no way to read may hold its parts elsewhere
      blueprint:
        'blueprint' in read && read.blueprint.size > 0
          ? read.blueprint
          : undefined,
      is: 'newer',
      version,
    };

  return 'why' in read
    ? broken(read.why)
    : { blueprint: read.blueprint, is: 'good' };
};

/** the parts by the rules of our own version, or the first wrong place */
const partsOf = (
  text: string,
  rest: Readonly<Record<string, unknown>>,
): { blueprint: Blueprint } | { why: string } => {
  // json lets a key stand twice and keeps the last: a merge does that, and a part would be gone unseen
  const keys = keysOf(text);

  const firstLines = new Map<string, number>();

  for (const { key, line } of keys) {
    const first = firstLines.get(key);
    if (first !== undefined)
      return {
        why: `${ keyIn(key) } stands twice, on lines ${ first } and ${ line }`,
      };
    firstLines.set(key, line);
  }

  const blueprint = new Map<string, Part>();

  for (const { key, line } of keys) {
    if (key === 'version') continue;
    const where = `line ${ line }: ${ keyIn(key) }`;
    if (!partId.safeParse(key).success)
      return { why: `${ where } is no part id, like b4` };
    const part = partShapes[ kindOf(key) ].safeParse(rest[ key ]);
    if (!part.success) return { why: `${ where } ${ slipOf(part.error) }` };
    blueprint.set(key, part.data);
  }

  // an arrow with an end that is not there is drawn by nobody and kept; a part with no section has no place at all
  for (const { key, line } of keys) {
    const part = blueprint.get(key);
    const why = part && nestingSlip(blueprint, key, part);
    if (why) return { why: `line ${ line }: ${ key } ${ why }` };
  }

  return { blueprint };
};

/** a branch can bring any words as a key, and an agent reads them here */
const keyIn = (key: string) =>
  partId.safeParse(key).success ? key : JSON.stringify(oneLine(key, 40));

/** json says no place when the slip is a sign it knows; ours is one part a line */
const wrongPart = (lines: readonly string[]) =>
  lines.findIndex(
    (line) =>
      line.startsWith('"') && !isJson(`{${ line.replace(/,\s*$/u, '') }}`),
  ) + 1;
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
const nestingSlip = (blueprint: Blueprint, id: string, part: Part) => {
  if (isArrow(part)) {
    const end = [ part.from, part.to ].find((one) => kindOf(one) === 'arrow');
    if (end) return `ends on ${ end }, which is an arrow`;

    return placeSlip(part);
  }
  const around = new Set([ id ]);

  for (let at = part.in; at !== undefined;) {
    if (around.has(at)) return 'sits inside itself';
    if (around.size > DEEPEST) return `sits more than ${ DEEPEST } sections deep`;
    around.add(at);
    const section = blueprint.get(at);
    if (!section) return `sits in ${ at }, which is not there`;
    at = isArrow(section) ? undefined : section.in;
  }

  return undefined;
};

/** the keys of the outer object with their lines, doubles and all; the text is known to be json */
const keysOf = (text: string) => {
  const keys: { key: string; line: number }[] = [];
  let depth = 0;
  let line = 1;
  let last = 0;

  // strings are taken whole, so a brace or a colon in somebody's words counts for nothing
  for (let at = 0; at < text.length;) {
    SIGN.lastIndex = at;
    const index = SIGN.exec(text)?.index;
    if (index === undefined) break;
    line += text.slice(last, index).split('\n').length - 1;
    last = index;
    const sign = text[ index ];
    at = sign === '"' ? stringEnd(text, index).end : index + 1;
    if (sign === '{' || sign === '[') depth += 1;
    else if (sign === '}' || sign === ']') depth -= 1;
    else if (depth === 1 && isKeyBefore(text, at))
      keys.push({ key: JSON.parse(text.slice(index, at)) as string, line });
  }

  return keys;
};

const SIGN = /["[\]{}]/gu;
const isKeyBefore = (text: string, at: number) => {
  COLON.lastIndex = at;

  return COLON.test(text);
};
const COLON = /\s*:/uy;

const byId = (a: string, b: string) =>
  a.slice(0, 1) === b.slice(0, 1) ? numberOf(a) - numberOf(b) : a < b ? -1 : 1;

/** the words of a file somebody else wrote stand in it, and an agent reads each line it gets as ours */
const broken = (why: string): BlueprintRead => ({
  is:  'broken',
  why: why.replaceAll(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').slice(0, 300),
});

export type BlueprintRead =
  | { blueprint: Blueprint; is: 'good' }
  /** somebody may be writing it this moment */
  | { is: 'empty' }
  | { is: 'broken'; why: string }
  /** shown as far as it can be read, and never written */
  | { blueprint: Blueprint | undefined; is: 'newer'; version: number };
