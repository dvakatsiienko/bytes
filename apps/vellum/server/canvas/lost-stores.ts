import { createHash } from 'node:crypto';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { isArrow, jsonOf } from '../../wire/index.ts';
import type { Canvas, CanvasPart } from '../../wire/index.ts';
import { readLog } from '../comments/index.ts';
import { readCanvas } from './canvas-file.ts';

/**
 * A drawing's edits and comments lie by its repo and its name, so a file that git moves or renames leaves them behind. Here:
 * whose they may be, and how they come along.
 */

/** the drawing its file held when it was last read or written here, one with nothing in it too */
export const lastIn = async (dir: string): Promise<Canvas | undefined> => {
  const text = await textAt(join(dir, LAST));
  const read = text === undefined ? undefined : readCanvas(text);

  return read?.is === 'good' ? read.canvas : undefined;
};

/** the drawing a file holds, if it holds one */
export const drawnIn = async (file: string) => {
  const text = await textAt(file);
  const read = text === undefined ? undefined : readCanvas(text);

  return read?.is === 'good' ? read.canvas : undefined;
};

/** a drawing's text in a few letters */
export const signOfText = (text: string) =>
  createHash('sha1').update(text).digest('hex').slice(0, 12);

/** half of its parts are in the other one, wherever a tidy or a hand has put them since. An arrow with no words tells nothing: each drawing has an a1 from b1 to b2 */
export const isAkin = (one: Canvas, other: Canvas) => {
  const telling = [ ...one ].filter(([ , part ]) => !isArrow(part) || part.text);
  const shared = telling.filter(([ id, part ]) => {
    const there = other.get(id);

    return there !== undefined && meantBy(id, there) === meantBy(id, part);
  });

  return shared.length > 0 && shared.length * 2 >= telling.length;
};

/** which part it is, and what it says; one that says nothing is told by its place */
const meantBy = (id: string, part: CanvasPart) => {
  if (isArrow(part)) return JSON.stringify([ part.from, part.to, part.text ]);
  if ('board' in part) return part.board;

  return part.text === '' ? jsonOf(id, part) : part.text;
};

export const isSameDrawing = (one: Canvas, other: Canvas) =>
  one.size === other.size &&
  [ ...one ].every(([ id, part ]) => {
    const there = other.get(id);

    return there !== undefined && jsonOf(id, there) === jsonOf(id, part);
  });

/** a drawing was read or edited there; a picture taken late can leave the folder alone */
export const isStore = (dir: string) =>
  [ LAST, EDITS, COMMENTS ].some((name) => existsSync(join(dir, name)));

/** the ones that stand: one he took away again is none */
export const commentsIn = async (dir: string) =>
  [ ...(await readLog(join(dir, COMMENTS))).comments.values() ].filter(
    ({ state }) => state !== 'taken back',
  ).length;

/** as it is this moment: asked again right before a move, since one may have been written while the rest was looked at */
export const commentsText = (dir: string) => textNow(join(dir, COMMENTS));

/**
 * One drawing under two names has one log: what was done under the new one goes on after what was done under the old, so
 * no number and no edit's id is given twice, and each can be taken back. Done twice, after a death, it says the same.
 */
export const carryEdits = (from: string, to: string) => {
  const [ here, there ] = [ from, to ].map((dir) =>
    (textNow(join(dir, EDITS)) ?? '').split('\n').flatMap(lineOf),
  ) as [Line[], Line[]];
  const isAnew = ({ kind }: Line) => kind === 'drawn anew';
  // what was done to an older drawing of that name is not its own: this one came as it was last under its old name, or else
  // with whatever came last
  const sign = signOfText(textNow(join(to, LAST)) ?? '');
  const came = here.findLastIndex((one) => one.now === sign);
  const began =
    came < 0
      ? here.findLastIndex((one) => isAnew(one) || one.kind === 'past vellum')
      : came;
  const own = here.slice(began + 1);
  carryDrawing(from, to);
  if (own.length === 0) return;
  const [ was, is ] = [ here, there ].map(
    (lines) => lines.filter(isAnew).length,
  ) as [number, number];
  const lines = own.map((line) =>
    JSON.stringify(
      typeof line.drawing === 'number'
        ? { ...line, drawing: line.drawing - was + is }
        : line,
    ),
  );
  // a line a death cut off spoils itself alone
  appendFileSync(join(to, EDITS), `\n${ lines.join('\n') }\n`);
};
/** the drawing as it was last seen under the new name is the last one now, and each keeps the time it was seen at: by it a part that is gone stood there or not */
const carryDrawing = (from: string, to: string) => {
  const numbers = [ from, to ].map((dir) => textNow(join(dir, NUMBERS)) ?? '');
  writeFileSync(join(to, NUMBERS), numbers.filter(Boolean).join('\n'));
  const [ last, before ] = [ from, to ].map((dir) => join(dir, LAST)) as [
    string,
    string,
  ];
  if (!existsSync(last)) return;
  if (existsSync(before)) {
    const kept = join(to, 'kept');
    mkdirSync(kept, { recursive: true });
    const highest = Math.max(
      0,
      ...readdirSync(kept).map((name) => Number.parseInt(name, 10) || 0),
    );
    renameSync(before, join(kept, `${ highest + 1 }.canvas.json`));
  }
  const { atime, mtime } = statSync(last);
  copyFileSync(last, before);
  utimesSync(before, atime, mtime);
};
const lineOf = (text: string): Line[] => {
  try {
    return [ JSON.parse(text) as Line ];
  } catch {
    return [];
  }
};

/** the names there are stores of */
export const storesIn = (dir: string) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? [ entry.name ] : [],
    );
  } catch {
    return [];
  }
};

/** what lay at `to` is kept inside; nothing else runs between the renames */
export const moveStore = (from: string, to: string, isThere: boolean) => {
  // no name of a drawing begins with a dot
  const aside = join(dirname(to), `.${ basename(to) }.${ Date.now() }`);
  if (isThere) renameSync(to, aside);
  mkdirSync(dirname(to), { recursive: true });
  renameSync(from, to);
  if (!isThere) return;
  mkdirSync(join(to, 'before-join'), { recursive: true });
  renameSync(aside, join(to, 'before-join', `${ Date.now() }`));
};

const LAST = 'last.canvas.json';
const EDITS = 'edits.jsonl';
const NUMBERS = 'highest-ids';
const COMMENTS = 'comments.jsonl';
const textAt = (path: string) => readFile(path, 'utf8').catch(() => undefined);
const textNow = (path: string) =>
  existsSync(path) ? readFileSync(path, 'utf8') : undefined;

/** a line of the log, as far as it matters here */
interface Line {
  drawing?: number;
  kind?:    string;
  now?:     string;
}
