import { randomInt } from 'node:crypto';

import { tanglesOf } from '../layout/index.ts';
import type { Tangle } from '../layout/index.ts';
import { InputError } from '../server/errors.ts';
import { dataDirOf, reposOf } from '../server/place.ts';
import { canvasApi, canvasPath, isArrow, isPlaced } from '../wire/index.ts';
import type {
  CanvasEntry,
  CanvasPart,
  CanvasView,
  Health,
  KeptDrawing,
  Landed,
} from '../wire/index.ts';
import { ensureServer, origin } from './ensure-server.ts';

/** a drawing for dima, one short command a change; the server alone writes the file */

/** the word itself, in this one place; the links' own is `wire/links.ts` */
export const CANVAS = 'canvas';

export const canvasUsage = `  ${ CANVAS }                           the drawings, by name and repo
  ${ CANVAS } <name>                    its parts, a line each, and the link for dima
  ${ CANVAS } <name> new <repo>         a new one, in frame or bytes: <repo>/vellum/<name>.canvas.json
  ${ CANVAS } <name> add <kind> <x,y> <words>
                                   box, circle, text, section or board, its left top corner at x,y; in a section
                                   (--in s1) that counts from the section's corner. --size 240,72 is the default
  ${ CANVAS } <name> add arrow <from> <to> [words]
  ${ CANVAS } <name> change <id> [words]
                                   and for add and change: --size w,h; --look card|pill for a box; --board <job>/<file>
                                   for a board; --line dashed|plain|two-way for an arrow. change alone has --from and --to
                                   for an arrow, and takes a look or a line off with none
  ${ CANVAS } <name> move <id> [x,y] [--in s2|none]
                                   with no x,y it stays where it is on the screen, and only its section changes
  ${ CANVAS } <name> delete <id>        with all that sits in it, and every arrow on them
  ${ CANVAS } <name> undo [edit]        gives back the last delete, or the one of that edit
  ${ CANVAS } <name> kept               the drawings a checkout or a hand replaced, and what gives one back
  ${ CANVAS } <name> give-back <n>      that one again
                                   an edit prints one line with the part's id and the edit's own. an arrow that
                                   «runs behind b4» or «lies on a2» can't be followed: move a part. «unknown» means the
                                   server went away under it: the same command with --edit <id> is safe to run again`;

export const canvas = async (args: string[]) => {
  const { flags, words } = split(args);
  const [ name, verb, ...rest ] = words;
  checkTaken(verb, rest, flags);
  checkPlace(await ensureServer());
  if (name === undefined) return list();

  switch (verb) {
    case undefined:
      return show(name);
    case 'new': {
      const { repo } = await call<{ repo: string }>('/api/canvases', {
        name,
        repo: rest[ 0 ] ?? '',
      });
      console.log(`${ name } is new in ${ repo }: ${ linkTo(name) }`);

      return;
    }
    case 'kept':
      return kept(name);
    case 'give-back': {
      const { parts } = await call<{ parts: number }>(
        canvasApi(name, 'give-back'),
        { name: rest[ 0 ] ?? '' },
      );
      console.log(`${ name } is back, ${ countOf(parts) }: ${ linkTo(name) }`);

      return;
    }
    default: {
      const id = flags.edit ?? newId();
      const asked = editOf(verb, rest, flags);

      return edit(name, verb, { ...asked, id });
    }
  }
};

/** a server on this port may be another checkout's: its repos are then not the ones this command means */
const checkPlace = ({ canvases }: Partial<Health>) => {
  if (process.env.VELLUM_URL) return;
  const ours = { data: dataDirOf(), repos: reposOf() };
  if (ours.data === undefined || ours.repos.length === 0)
    throw new Error(
      'a worktree never draws in the real repos: set VELLUM_REPOS and VELLUM_DATA to folders of its own',
    );
  if (!canvases)
    throw new Error(
      `the server at ${ origin } runs older code and draws no canvas: it needs a restart`,
    );
  if (
    canvases.data !== ours.data ||
    canvases.repos.join(':') !== ours.repos.join(':')
  )
    throw new Error(
      `the server at ${ origin } draws in ${ canvases.repos.join(' and ') || 'no repo' }, and not in ${ ours.repos.join(' and ') }: give yours a PORT of its own`,
    );
};

const list = async () => {
  const all = await call<CanvasEntry[]>('/api/canvases');
  console.log(
    all
      .map(
        ({ name, repo, why }) => `${ name } in ${ repo }${ why ? `: ${ why }` : '' }`,
      )
      .join('\n') || 'no canvas yet',
  );
};

const show = async (name: string) => {
  const { broken, isLast, loose, parts, repo, why } = await call<CanvasView>(
    canvasApi(name),
  );
  if (broken.length > 0)
    console.error(
      `vellum: an edit that can't be read in the log of ${ name }, ${ broken.join(', ') }: sent again with its id it lands twice`,
    );
  const lost = new Map(loose.map((one) => [ one.id, one.lost ]));
  if (parts) {
    const tangles = tanglesOf(new Map(Object.entries(parts)));
    console.log(
      [
        `${ name } in ${ repo }, ${ countOf(Object.keys(parts).length) }: ${ linkTo(name) }`,
        ...Object.entries(parts).map(
          ([ id, part ]) =>
            `${ describePart(id, part) }${ lost.has(id) ? `, not drawn: there is no ${ lost.get(id) }` : '' }${ describeTangle(tangles.get(id)) }`,
        ),
      ].join('\n'),
    );
  }
  if (why)
    throw new InputError(
      `${ why }${ parts ? `; ${ isLast ? 'this is the last good drawing, and ' : '' }no edit goes in` : '' }`,
    );
};

const describePart = (id: string, part: CanvasPart) => {
  const text = part.text ? ` ${ JSON.stringify(part.text) }` : '';
  if ('from' in part)
    return `${ id } ${ part.from } → ${ part.to }${ part.line ? ` ${ part.line }` : '' }${ text }`;
  const more = [
    part.in && ` in ${ part.in }`,
    'look' in part && part.look && ` ${ part.look }`,
    'board' in part && ` shows ${ JSON.stringify(part.board) }`,
  ];

  return `${ id } at ${ part.at.join() } size ${ part.size.join() }${ more.filter(Boolean).join('') }${ text }`;
};

/** a line nobody can follow is said, so the one who drew it moves a part */
const describeTangle = (tangle: Tangle | undefined) =>
  [
    ...(tangle?.behind.length
      ? [ `runs behind ${ tangle.behind.join(' ') }` ]
      : []),
    ...(tangle?.along.length ? [ `lies on ${ tangle.along.join(' ') }` ] : []),
  ]
    .map((one) => `, ${ one }`)
    .join('');

/** what the edit made of the arrows it touched: its own, and with a part those that end on it or run behind it, or on what sits in it */
const tanglesNear = async (name: string, id: string) => {
  // the edit is in, whatever comes of this look
  const view = await call<CanvasView>(canvasApi(name)).catch(() => undefined);
  const parts = new Map(Object.entries(view?.parts ?? {}));
  const isTouched = (one: string): boolean => {
    const part = parts.get(one);

    return (
      one === id ||
      (isPlaced(part) && part.in !== undefined && isTouched(part.in))
    );
  };

  return [ ...tanglesOf(parts) ]
    .flatMap(([ arrow, tangle ]) => {
      if (arrow === id) return describeTangle(tangle);
      const part = parts.get(arrow);
      const near = [
        ...tangle.behind,
        ...(part && isArrow(part) ? [ part.from, part.to ] : []),
      ];

      return near.some(isTouched)
        ? describeTangle(tangle).replace(', ', `, ${ arrow } `)
        : [];
    })
    .join('');
};

const kept = async (name: string) => {
  const drawings = await call<KeptDrawing[]>(canvasApi(name, 'kept'));
  console.log(
    drawings
      .map(
        ({ at, name: which, parts }) =>
          `${ which }: ${ parts === undefined ? 'broken' : countOf(parts) }, from ${ at } — ${ CANVAS } ${ name } give-back ${ which }`,
      )
      .join('\n') || 'nothing was replaced from outside',
  );
};

/** what a verb has no use for is said, never dropped: he reads «changed» and believes it */
const checkTaken = (
  verb: string | undefined,
  rest: readonly string[],
  flags: Flags,
) => {
  const kind = verb === 'add' ? rest[ 0 ] : undefined;
  const asked = [ verb, kind ].filter(Boolean).join(' ');
  const taken = TAKEN[ asked ] ?? TAKEN[ verb ?? '' ] ?? { flags: [] };
  const flag = FLAGS.find(
    (one) => flags[ one ] !== undefined && !taken.flags.includes(one),
  );
  if (flag)
    throw new Error(
      `${ asked || 'a list' } takes no --${ flag }${ flag === 'in' && verb === 'change' ? ': move puts a part in a section' : '' }`,
    );
  const extra = taken.words === undefined ? undefined : rest[ taken.words ];
  if (extra !== undefined)
    throw new Error(`${ asked } has no use for «${ extra }»`);
  if (
    (verb === 'change' || verb === 'move') &&
    rest.length < 2 &&
    FLAGS.every((one) => one === 'edit' || flags[ one ] === undefined)
  )
    throw new Error(`${ verb } ${ rest[ 0 ] ?? '' }: to what?`);
};

/** the edit as the server takes it; what is wrong with a value the server says, by its own rules */
const editOf = (verb: string, rest: readonly string[], flags: Flags) => {
  const [ first = '', ...more ] = rest;

  switch (verb) {
    case 'add': {
      if (first === 'arrow') {
        const [ from, to, ...words ] = more;

        return {
          does: 'add',
          kind: first,
          part: { from, line: flags.line, text: textOf(words), to },
        };
      }
      const [ at = '', ...words ] = more;

      return {
        does: 'add',
        kind: first,
        part: {
          at:    pairOf(at),
          board: flags.board,
          in:    flags.in,
          look:  flags.look,
          size:  pairOf(flags.size ?? '240,72'),
          text:  words.join(' '),
        },
      };
    }
    case 'change': {
      const { edit: _edit, size, ...others } = flags;
      const text = textOf(more);
      const set = Object.fromEntries(
        Object.entries(others).map(([ field, value ]) => [
          field,
          value === 'none' ? null : value,
        ]),
      );

      return {
        does: 'change',
        part: first,
        set:  {
          ...set,
          ...(size === undefined ? {} : { size: pairOf(size) }),
          ...(text === undefined ? {} : { text }),
        },
      };
    }
    case 'move': {
      const [ at ] = more;

      return {
        at:   at === undefined ? undefined : pairOf(at),
        does: 'move',
        in:   flags.in === 'none' ? null : flags.in,
        part: first,
      };
    }
    case 'delete':
      return { does: 'delete', part: first };
    case 'undo':
      return { does: 'undo', edit: first === '' ? undefined : first };
    default:
      throw new Error(`${ CANVAS } has no ${ verb } — vellum --help`);
  }
};

const edit = async (name: string, verb: string, asked: { id: string }) => {
  const landed = await call<Landed>(canvasApi(name, 'edit'), asked).catch(
    (error: unknown): Landed => {
      if (error instanceof InputError) throw error;

      return { is: 'unknown', why: (error as Error).message };
    },
  );

  switch (landed.is) {
    case 'saved': {
      const also =
        landed.also.length > 0 ? ` with ${ landed.also.join(' ') }` : '';
      console.log(
        `${ landed.part }${ also } ${ DONE[ verb ] }, edit ${ landed.edit }${ verb === 'delete' ? '' : await tanglesNear(name, landed.part) }`,
      );

      return;
    }
    case 'refused':
      throw new InputError(`not saved: ${ landed.why }`);
    case 'unknown':
      console.log(
        `unknown, edit ${ asked.id }: ${ landed.why }. run it again with --edit ${ asked.id }`,
      );
      process.exitCode = 3;

      return;
    default:
      landed satisfies never;
  }
};

const DONE: Record<string, string> = {
  add:    'added',
  change: 'changed',
  delete: 'deleted',
  move:   'moved',
  undo:   'back',
};

const call = async <T>(path: string, body?: object): Promise<T> => {
  const response = await fetch(
    `${ origin }${ path }`,
    body && {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    },
  ).catch((error: unknown) => {
    throw new Error('the server went away', { cause: error });
  });
  const answer: unknown = await response.json().catch((error: unknown) => {
    throw new Error('the server went away', { cause: error });
  });
  if (response.ok) return answer as T;
  const { error } = answer as { error: string };
  throw response.status < 500 ? new InputError(error) : new Error(error);
};

const linkTo = (name: string) => `${ origin }${ canvasPath(name) }`;

const countOf = (parts: number) => `${ parts } ${ parts === 1 ? 'part' : 'parts' }`;

/** `40,80`; what is no pair of numbers goes as it is, and is refused by its name */
const pairOf = (text: string) =>
  /^-?\d+,-?\d+$/u.test(text) ? text.split(',').map(Number) : text;

const textOf = (words: readonly string[]) =>
  words.length > 0 ? words.join(' ') : undefined;

/** short to read back and to type; a canvas has some thousand edits at most, of 2 billion ids */
const newId = () =>
  Array.from({ length: 6 }, () => LETTERS[ randomInt(LETTERS.length) ]).join('');
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789';

/** by hand, since a place may start with a minus; after `--` all is words */
const split = (args: readonly string[]) => {
  const flags: Flags = {};
  const words: string[] = [];

  for (let at = 0; at < args.length; at += 1) {
    const arg = args[ at ] ?? '';
    if (arg === '--') {
      words.push(...args.slice(at + 1));
      break;
    }
    if (!arg.startsWith('--')) {
      words.push(arg);
      continue;
    }
    const flag = FLAGS.find((one) => arg === `--${ one }`);
    const value = args[ at + 1 ];
    if (!flag || value === undefined)
      throw new Error(
        flag
          ? `${ arg } needs a value`
          : `no ${ arg } — vellum --help; words that start with -- go after a --`,
      );
    flags[ flag ] = value;
    at += 1;
  }

  return { flags, words };
};
const FLAGS = [
  'board',
  'edit',
  'from',
  'in',
  'line',
  'look',
  'size',
  'to',
] as const;
/** the flags of each verb, and how many words after it when they are counted; the server knows which fields a changed part has */
const TAKEN: Record<
  string,
  { flags: readonly (typeof FLAGS)[ number ][]; words?: number }
> = {
  add:           { flags: FLAGS },
  'add arrow':   { flags: [ 'edit', 'line' ] },
  'add board':   { flags: [ 'board', 'edit', 'in', 'size' ] },
  'add box':     { flags: [ 'edit', 'in', 'look', 'size' ] },
  'add circle':  { flags: [ 'edit', 'in', 'size' ] },
  'add section': { flags: [ 'edit', 'in', 'size' ] },
  'add text':    { flags: [ 'edit', 'in', 'size' ] },
  change:        { flags: FLAGS.filter((one) => one !== 'in') },
  delete:        { flags: [ 'edit' ], words: 1 },
  'give-back':   { flags: [], words: 1 },
  kept:          { flags: [], words: 0 },
  move:          { flags: [ 'edit', 'in' ], words: 2 },
  new:           { flags: [], words: 1 },
  undo:          { flags: [ 'edit' ], words: 1 },
};
type Flags = Partial<Record<(typeof FLAGS)[ number ], string>>;
