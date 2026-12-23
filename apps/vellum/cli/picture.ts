import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { linesIn, rectsOf, routesOf } from '../layout/index.ts';
import type { Rect } from '../layout/index.ts';
import { InputError } from '../server/errors.ts';
import { isArrow, kindOf, picturePath } from '../wire/index.ts';
import type { CanvasPart } from '../wire/index.ts';

/** a canvas as dima sees it, for an agent to look at: the page itself, in a browser with no window */

/** a png of all of it, of a section or an arrow whole, or of a part with what stands around it; gives its path */
export const takePicture = async (
  origin: string,
  { id, name, parts, theme }: Wanted,
): Promise<Picture> => {
  const { h, w, x, y } = areaOf(parts, id);
  const zoom = Math.min(1, MOST_PX / Math.max(w, h));
  const [ wide, high ] = [ Math.ceil(w * zoom), Math.ceil(h * zoom) ];
  const sharp = Math.min(2, MOST_PX / Math.max(wide, high));
  const dir = join(tmpdir(), 'vellum-pictures');
  mkdirSync(dir, { recursive: true });
  const run = randomUUID().slice(0, 8);
  const file = join(
    dir,
    `${ [ name, id, theme, run ].filter(Boolean).join('-') }.png`,
  );
  const session = `vellum-picture-${ run }`;

  try {
    await browse(session, [
      '--headed',
      'false',
      '--color-scheme',
      theme,
      'set',
      'viewport',
      ...[ wide, high, sharp ].map(String),
    ]);
    await browse(session, [
      'open',
      `${ origin }${ picturePath(name, { scale: zoom, x: -x * zoom, y: -y * zoom }) }`,
    ]);
    await browse(session, [ 'wait', '[data-picture="drawn"]' ]);
    await browse(session, [ 'screenshot', file ]);
  } finally {
    await browse(session, [ 'close' ]).catch(() => undefined);
  }

  return { file, letters: Math.round(LETTERS_PX * zoom * sharp) };
};

/** what the picture shows, on the canvas's own ground */
const areaOf = (parts: Parts, id: string | undefined): Rect => {
  const rects = rectsOf(parts);
  const ways = new Map(
    [ ...routesOf(parts, rects) ].map(([ arrow, { corners, words }]) => [
      arrow,
      [ ...linesIn(corners), ...(words ? [ words ] : []) ],
    ]),
  );
  const all = grown(
    around([ ...rects.values(), ...[ ...ways.values() ].flat() ]),
    AIR,
  );
  const part = id === undefined ? undefined : parts.get(id);
  if (id === undefined || !part) return all;
  if (isArrow(part)) {
    const way = ways.get(id);
    if (!way)
      throw new InputError(
        `${ id } is not drawn: ${ part.from } or ${ part.to } is gone`,
      );

    return grown(
      around([
        ...way,
        ...[ part.from, part.to ].flatMap((end) => rects.get(end) ?? []),
      ]),
      AIR,
    );
  }
  const own = around([ rects.get(id) ?? all ]);

  // no further than the drawing itself
  return kindOf(id) === 'section'
    ? grown(own, AIR)
    : common(grown(own, NEIGHBOURS), all);
};

const around = (rects: readonly Rect[]): Rect => {
  const x = Math.min(...rects.map((one) => one.x));
  const y = Math.min(...rects.map((one) => one.y));

  return {
    h: Math.max(...rects.map((one) => one.y + one.h)) - y,
    w: Math.max(...rects.map((one) => one.x + one.w)) - x,
    x,
    y,
  };
};
const grown = ({ h, w, x, y }: Rect, by: number): Rect => ({
  h: h + 2 * by,
  w: w + 2 * by,
  x: x - by,
  y: y - by,
});
const common = (one: Rect, other: Rect): Rect => {
  const [ x, y ] = [ Math.max(one.x, other.x), Math.max(one.y, other.y) ];

  return {
    h: Math.min(one.y + one.h, other.y + other.h) - y,
    w: Math.min(one.x + one.w, other.x + other.w) - x,
    x,
    y,
  };
};

/** a call that is stopped halfway closes nothing, so the browser goes by itself after a minute */
const browse = async (session: string, args: readonly string[]) => {
  // a tool of the mac, no package of this repo
  const browser = 'agent-browser';
  // a setting of the shell could mean a browser that is open on his screen
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([ name ]) => !name.startsWith('AGENT_BROWSER_'),
    ),
  );
  await promisify(execFile)(
    browser,
    [ '--session', session, '--idle-timeout', '1m', ...args ],
    {
      env,
      timeout: 20_000,
    },
  ).catch((error: NodeJS.ErrnoException & { stderr?: string }) => {
    throw new Error(
      error.code === 'ENOENT'
        ? 'a picture needs agent-browser: brew install agent-browser'
        : `no picture: ${ error.stderr?.trim() || error.message }`,
      { cause: error },
    );
  });
};

/** the long side of a picture; a larger one is made smaller by whoever looks at it, and its words go */
const MOST_PX = 2400;
/** a part's words */
const LETTERS_PX = 14;
/** round all that is shown, and round one part */
const AIR = 48;
const NEIGHBOURS = 240;

type Parts = ReadonlyMap<string, CanvasPart>;

interface Wanted {
  id:    string | undefined;
  name:  string;
  parts: Parts;
  theme: 'dark' | 'light';
}

interface Picture {
  file:    string;
  /** how high a part's words are in it, in px */
  letters: number;
}
