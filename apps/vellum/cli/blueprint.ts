import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';

import {
  faultsSeen,
  goneWith,
  MOST_PARTS,
  NOWHERE,
  partLine,
  sayFault,
  tooFull,
} from '../layout/index.ts';
import { InputError } from '../server/errors.ts';
import { dataDirOf, reposOf } from '../server/place.ts';
import {
  blueprintApi,
  blueprintPath,
  COLOURS,
  DIMA,
  endsOn,
  isArrow,
  isLoose,
  isPlaced,
  LETTER_SIZES,
  noPlace,
  readEndWord,
  readMarked,
  sayDeleted,
} from '../wire/index.ts';
import type {
  BlueprintEntry,
  BlueprintPart,
  BlueprintView,
  Health,
  KeptDrawing,
  Landed,
} from '../wire/index.ts';
import { blueprintComments, waitOnBlueprint } from './blueprint-comments.ts';
import { call, callUntil, NotNowError } from './client.ts';
import { asksOf } from './comments.ts';
import { ensureServer, origin } from './ensure-server.ts';
import { takePicture } from './picture.ts';
import { warnBroken } from './words.ts';

/** a drawing for dima, one short command a change; the server alone writes the file */

/** the word itself, in this one place; the links' own is `wire/links.ts` */
export const BLUEPRINT = 'blueprint';

export const blueprintUsage = `  ${ BLUEPRINT }                        the drawings, by name and repo
  ${ BLUEPRINT } <name>                 its parts, a line each, and the link for dima. b4~k3f9 is b4 and its mark, how it
                                   stood as you saw it: use the id with its mark, and an edit never goes over
                                   what dima or another agent changed since. with no mark it goes only over
                                   your own work, or what nobody touched: an answer gives no mark for what you
                                   have not read. all that give no name are one «an agent», and go over each other --as <your name> with each edit
                                   says whose it is
  ${ BLUEPRINT } <name> new <repo>      a new one, in frame or bytes: <repo>/vellum/<name>.blueprint.json
  ${ BLUEPRINT } <name> draw <repo> <file> a new one from a parts file, laid out for you, whole or not at all; - reads the
                                   standard input. a line a part, no place and no size:
                                     section app down: the app       its parts stand further in below it, one
                                       box list: the list            under the other; without down side by side
                                       card log: a title\\nmore      \\n begins a new line
                                     next                            begins a new row
                                     circle you                      with no words it goes by its name
                                     you -> list: a pick             <-> both ways, -- plain, ..> dashed
                                     you.right25 -> list.top         from a quarter down its right side to the middle
                                                                     of the top; .centre aims at the true middle
                                     box list green large: its words a colour, ${ COLOURS.join(', ') }, and letters, ${ LETTER_SIZES.join(' or ') },
                                                                     behind the name of any but a screen; you -> list red: an arrow's
                                   box, card, pill, circle, text, section, and screen <name> <design>/<file>
                                     level store: the store          a section that opens and closes: closed it is one
                                                                     tile that says how much it holds
                                     about you: more words           shown beside the drawing once you is picked
                                   with a level in it at most ${ MOST_PARTS } parts stand in the top view and in each level and section
  ${ BLUEPRINT } <name> dig <level> <file> draws a parts file into a level of it, as one edit: a name that is an id there means
                                   that part, which keeps its id and comments and moves only to make room; what the file
                                   leaves out stays and is named; «gone b4» or «gone a2» takes one away; an arrow may end on any id of the blueprint.
                                   it prints the link that opens the level: send dima that one
  ${ BLUEPRINT } <name> check           what reads badly in it, exit 1 when something does
  ${ BLUEPRINT } <name> tidy [section]  lays it all out anew, or one section, in the order it is read now: ids, words and
                                   arrows stay. a part you gave an x,y is pinned: it stays, and the rest goes round it;
                                   so does one dima placed, and the list says «placed by dima» on it.
                                   a size you gave a part with no x,y is worked out anew
  ${ BLUEPRINT } <name> free <id>|all   takes the pin off, so the next tidy may move it; an arrow's two ends go where
                                   the layout likes again
  ${ BLUEPRINT } <name> picture [id] [light|dark]
                                   a png of it as dima sees it, or of one section, arrow or part with what stands
                                   around it, for you to look at; it prints the file's path
  ${ BLUEPRINT } <name> add <kind> [x,y] <words>
                                   box, circle, text, section or screen; with no x,y after the last one there, else
                                   its left top corner at x,y, and pinned. in a section (--in s1) that counts from
                                   the section's corner. with no --size w,h it is as large as its words need,
                                   and a screen has the shape of its page.
                                   words that begin like 1,200 go in quotes with the rest
  ${ BLUEPRINT } <name> add arrow <from> <to> [words]
                                   b1.right25 b2.centre say where on a part it ends, here and in --from and --to;
                                   with the part alone the layout picks the end; a change to the part it is on
                                   already leaves its place, and free <id> takes that off
  ${ BLUEPRINT } <name> change <id> [words]
                                   and for add and change: --size w,h; --look card|pill for a box; --screen <design>/<file>
                                   for a screen; --about "more words" for any but an arrow; --level yes for a section
                                   that opens and closes; --line dashed|plain|two-way for an arrow; --colour ${ COLOURS.join('|') }
                                   for any but a screen; --letters ${ LETTER_SIZES.join('|') } for any but a screen and an arrow, and the
                                   part grows with them. change alone has --from and --to for an arrow, and takes a look,
                                   a line, a level, a colour, the letters or an about off with none
  ${ BLUEPRINT } <name> move <id> [x,y] [--in s2|none]
                                   with no x,y it stays where it is in the window and only its section changes, its
                                   pin goes; with one it is pinned there
  ${ BLUEPRINT } <name> delete <id>     with all that sits in it, and every arrow on them
  ${ BLUEPRINT } <name> undo [edit]     takes back your last edit, whatever it was, or the one of that edit id; again,
                                   the one before. one that somebody changed since is told once and gone past
  ${ BLUEPRINT } <name> redo            does again what your last undo took back, until you make a new edit
  ${ BLUEPRINT } <name> comments --as <name> [5 7]
                                   what is said on it, every open comment or these; and claim, answer (lines on the
                                   standard input) and open <id|x,y> <words>, your question
                                   first, --ask or --pick when he can tick it, as with comments <design>
  ${ BLUEPRINT } <name> wait --as <name>   a block each time dima calls an agent, until stopped; run it under Monitor
  ${ BLUEPRINT } <name> kept            the drawings a checkout or a hand replaced, and what gives one back
  ${ BLUEPRINT } <name> give-back <n>   that one again; «last» brings back a deleted blueprint, with all that was said on it
  ${ BLUEPRINT } <name> rename <new>    with all that was said and done on it; old links to it lead nowhere
  ${ BLUEPRINT } <name> rename-deleted <new>
                                   the deleted blueprint of that name, and the name is free for another
                                   an edit prints one line with the part's id and the edit's own. what reads
                                   badly now stands behind it, like «a1 runs behind b4»: move a part. «unknown» means the
                                   server went away under it: the same command with --edit <id> is safe to run again.
                                   «not now», exit 4: nothing was saved, for its file is gone or broken, a merge maybe, or dima
                                   had the part in his hand all the time`;

export const blueprint = async (args: string[]) => {
  const { flags, words } = split(args);
  const [ name, verb, ...said ] = words;
  const rest = withPlainIds(verb, said);
  const by = () => {
    const who = flags.as?.trim().toLowerCase();
    if (!who || who === DIMA)
      throw new Error(
        `${ verb } needs --as <your name>, e.g. --as clio: dima reads it under your words`,
      );

    return who;
  };
  /** an edit goes in with no name too, as «an agent» */
  const writer = () => (flags.as === undefined ? undefined : by());
  checkTaken(verb, rest, flags);
  checkPlace(await ensureServer());
  if (name === undefined) return list();

  switch (verb) {
    case undefined:
      return show(name);
    case 'new': {
      const { repo } = await callNamed<{ repo: string }>(
        name,
        '/api/blueprints',
        { name, repo: rest[ 0 ] ?? '' },
      );
      console.log(`${ name } is new in ${ repo }: ${ linkTo(name) }`);

      return;
    }
    case 'draw':
      return draw(name, rest[ 0 ] ?? '', rest[ 1 ]);
    case 'check': {
      const { parts, why } = await call<BlueprintView>(blueprintApi(name));
      if (!parts) throw new InputError(why ?? `${ name } holds no drawing`);
      const faults = badIn(new Map(Object.entries(parts)));
      // no fault: he left it for later
      const stray = Object.entries(parts).flatMap(([ id, part ]) =>
        isArrow(part) && (isLoose(part.from) || isLoose(part.to)) ? [ id ] : [],
      );
      const last = `${ stray.length > 0 ? `; ${ stray.join(', ') } ${ stray.length === 1 ? NOWHERE : 'go nowhere yet' }` : '' }${ why ? `, the last good drawing: ${ why }` : '' }`;
      if (faults.length > 0)
        throw new InputError(
          [
            `${ faults.length } ${ faults.length === 1 ? 'thing reads' : 'things read' } badly in ${ name }${ last }`,
            ...faults.map(({ says }) => says),
          ].join('\n'),
        );
      console.log(
        `nothing reads badly in ${ name }, ${ countOf(Object.keys(parts).length) }${ last }`,
      );

      return;
    }
    case 'dig':
      return dig(name, rest, writer(), flags.edit);
    case 'comments':
      return blueprintComments(name, by(), {
        asks:    asksOf({ ask: flags.ask !== undefined, pick: flags.pick }),
        section: flags.in,
        words:   rest,
      });
    case 'wait':
      return waitOnBlueprint(name, by());
    case 'picture':
      return picture(name, rest);
    case 'kept':
      return kept(name);
    case 'give-back': {
      const { parts } = await call<{ parts: number }>(
        blueprintApi(name, 'give-back'),
        { name: rest[ 0 ] ?? '' },
      );
      console.log(`${ name } is back, ${ countOf(parts) }: ${ linkTo(name) }`);

      return;
    }
    case 'rename': {
      const to = rest[ 0 ] ?? '';
      await callNamed(to, blueprintApi(name, 'rename'), { to });
      console.log(`${ name } is ${ to } now: ${ linkTo(to) }`);

      return;
    }
    case 'rename-deleted': {
      const to = rest[ 0 ] ?? '';
      const { repo } = await callNamed<{ repo: string }>(
        to,
        blueprintApi(name, 'rename-deleted'),
        { to },
      );
      console.log(`the deleted ${ name } of ${ repo } is ${ to } now`);

      return;
    }
    default: {
      const id = flags.edit ?? newId();
      const asked = editOf(verb, rest, flags);

      return edit(name, verb, { ...asked, by: writer(), id });
    }
  }
};

/** a server on this port may be another checkout's: its repos are then not the ones this command means */
const checkPlace = ({ blueprints }: Partial<Health>) => {
  if (process.env.VELLUM_URL) return;
  const ours = { data: dataDirOf(), repos: reposOf() };
  if (ours.data === undefined || ours.repos.length === 0)
    throw new Error(
      'a worktree never draws in the real repos: set VELLUM_REPOS and VELLUM_DATA to folders of its own',
    );
  if (!blueprints)
    throw new Error(
      `the server at ${ origin } runs older code and draws no blueprint: it needs a restart`,
    );
  if (
    blueprints.data !== ours.data ||
    blueprints.repos.join(':') !== ours.repos.join(':')
  )
    throw new Error(
      `the server at ${ origin } draws in ${ blueprints.repos.join(' and ') || 'no repo' }, and not in ${ ours.repos.join(' and ') }: give yours a PORT of its own`,
    );
};

const list = async () => {
  const all = await call<BlueprintEntry[]>('/api/blueprints');
  console.log(
    all
      .map(
        ({ name, repo, says, why }) =>
          `${ name } in ${ repo }${ [ says, why ].map((one) => (one ? `: ${ one }` : '')).join('') }`,
      )
      .join('\n') || 'no blueprint yet',
  );
};

const show = async (name: string) => {
  const {
    broken,
    brokenComments,
    comments,
    isLast,
    loose,
    parts,
    placedByDima,
    repo,
    why,
  } = await call<BlueprintView>(blueprintApi(name));
  warnBroken(brokenComments);
  const waiting = comments.filter(({ turn }) => turn === 'agent').length;
  if (broken.length > 0)
    console.error(
      `vellum: an edit that can't be read in the log of ${ name }, ${ broken.join(', ') }: sent again with its id it lands twice`,
    );
  const lost = new Map(loose.map((one) => [ one.id, one.lost ]));
  if (parts) {
    const all = new Map(Object.entries(parts));
    const his = new Set(placedByDima);
    console.log(
      [
        `${ name } in ${ repo }, ${ countOf(Object.keys(parts).length) }: ${ linkTo(name) }`,
        ...[ ...all.keys() ].map(
          (id) =>
            `${ partLine(all, id, his) }${ lost.has(id) ? `, not drawn: there is no ${ lost.get(id) }` : '' }`,
        ),
        // a lost end is said on its arrow's own line
        ...badIn(all)
          .filter(({ is }) => is !== 'with no end')
          .map(({ says }) => `reads badly: ${ says }`),
        ...(waiting > 0
          ? [
              `${ waiting } ${ waiting === 1 ? 'comment waits' : 'comments wait' } for an agent: ${ BLUEPRINT } ${ name } comments --as <your name>`,
            ]
          : []),
      ].join('\n'),
    );
  }
  if (why)
    throw new InputError(
      `${ why }${ parts ? `; ${ isLast ? 'this is the last good drawing, and ' : '' }no edit goes in` : '' }`,
    );
};

const drawingNow = async (name: string) => {
  // whatever comes of this look, the edit goes on
  const view = await call<BlueprintView>(blueprintApi(name)).catch(
    () => undefined,
  );

  return {
    parts:        view?.parts && new Map(Object.entries(view.parts)),
    placedByDima: view?.placedByDima ?? [],
  };
};

/** what a tidy left where it is because dima put it there, in the whole drawing or in one section */
const hisIn = (
  { parts, placedByDima }: Awaited<ReturnType<typeof drawingNow>>,
  section: string | undefined,
) => {
  const own = section && parts ? goneWith(parts, section) : undefined;
  const his = placedByDima.filter(
    (id) => id !== section && (own?.has(id) ?? true),
  ).length;

  return his === 0
    ? ''
    : `; dima placed ${ countOf(his) }, ${ his === 1 ? 'it stays' : 'they stay' }`;
};

/**
 * What reads badly now of the part an edit was about: itself, what sits in it, and the arrows that end on it; of all with
 * none. An arrow far from it may have got another way by the edit, so what was not there before is said too.
 */
const faultsNear = (
  before: ReadonlyMap<string, BlueprintPart> | undefined,
  parts: ReadonlyMap<string, BlueprintPart>,
  id: string | undefined,
) => {
  const known = before && new Set(badIn(before).map(({ says }) => says));
  const isTouched = (one: string): boolean => {
    const part = parts.get(one);
    if (id === undefined || one === id) return true;
    if (part && isArrow(part)) return endsOn(part).some(isTouched);

    return part?.in !== undefined && isTouched(part.in);
  };

  return badIn(parts)
    .filter(
      (bad) => bad.parts.some(isTouched) || (known && !known.has(bad.says)),
    )
    .map(({ says }) => `, ${ says }`)
    .join('');
};

/** what reads badly in a drawing, closed and open, and where more stands than one look takes in */
const badIn = (parts: ReadonlyMap<string, BlueprintPart>) => [
  ...faultsSeen(parts).map((fault) => ({ ...fault, says: sayFault(fault) })),
  ...tooFull(parts).map(({ count, section }) => ({
    is:    'too full',
    parts: section === undefined ? [] : [ section ],
    says:  `${ section ?? 'the top view' } holds ${ count } parts, and one look takes in ${ MOST_PARTS }`,
  })),
];

/** a parts file as a new blueprint; the names in it are gone after this, so each is told with the id it got */
const draw = async (name: string, repo: string, file: string | undefined) => {
  if (file === undefined)
    throw new Error(
      `draw: which parts file? ${ BLUEPRINT } <name> draw <repo> <file>`,
    );
  const text = textIn(file);
  const { ids, repo: where } = await callNamed<{
    ids:  Record<string, string>;
    repo: string;
  }>(name, '/api/blueprints', { draw: text, name, repo });
  const named = Object.entries(ids);
  console.log(
    [
      `${ name } is drawn in ${ where }, ${ countOf(named.length) } and the arrows: ${ linkTo(name) }`,
      ...named.map(([ called, id ]) => `${ id } ${ called }`),
    ].join('\n'),
  );
};

/** a call that gives something this name; when a deleted drawing has it still, the refusal says both ways out */
const callNamed = <T>(name: string, path: string, body: object) =>
  call<T>(path, body).catch((error: unknown): never => {
    const why = sayDeleted(name);
    throw error instanceof InputError && error.message === why
      ? new InputError(
          [
            `${ why }. to have it back:`,
            `bun run vellum ${ BLUEPRINT } ${ name } give-back last`,
            'or to free its name:',
            `bun run vellum ${ BLUEPRINT } ${ name } rename-deleted ${ name }-old`,
          ].join('\n'),
        )
      : error;
  });

const textIn = (file: string) => {
  try {
    return readFileSync(file === '-' ? 0 : file, 'utf8');
  } catch (error) {
    throw new Error(`${ file } can't be read: ${ (error as Error).message }`, {
      cause: error,
    });
  }
};

/** a parts file drawn into one level: what each name became, what was left out, and the link that opens it */
const dig = async (
  name: string,
  [ level, file ]: readonly string[],
  by: string | undefined,
  again: string | undefined,
) => {
  if (level === undefined || file === undefined)
    throw new Error(
      `dig: which level, and which parts file? ${ BLUEPRINT } <name> dig <level> <file>`,
    );
  const text = textIn(file);
  const asked = {
    by,
    does: 'dig',
    draw: text,
    id:   again ?? newId(),
    part: level,
  };
  const landed = await edit(name, 'dig', asked);
  if (landed?.is !== 'saved') return;
  // a server older than this command says nothing of them
  const { left, made } = landed.dug ?? { left: [], made: [] };
  console.log(
    [
      ...made.map(
        ({ id, name: called }) => `${ landed.marks?.[ id ] ?? id } ${ called }`,
      ),
      ...(left.length > 0
        ? [ `not in the file, and still there: ${ left.join(' ') }` ]
        : []),
      `the link that opens it: ${ linkTo(name, level) }`,
    ].join('\n'),
  );
};

const picture = async (name: string, asked: readonly string[]) => {
  const themes = asked.filter((one) => one === 'dark' || one === 'light');
  const [ id, more ] = asked.filter((one) => one !== 'dark' && one !== 'light');
  if (more !== undefined || themes.length > 1)
    throw new Error('picture: one part at most, and light or dark');
  const {
    isLast,
    parts: all,
    why,
  } = await call<BlueprintView>(blueprintApi(name));
  const parts = new Map(Object.entries(all ?? {}));
  // an arrow that lost its ends is drawn by nobody
  if (![ ...parts.values() ].some(isPlaced))
    throw new InputError(why ?? `${ name } holds nothing to show`);
  if (id !== undefined && !parts.has(id))
    throw new InputError(`there is no ${ id } in ${ name }`);
  const { file, letters } = await takePicture(origin, {
    id,
    name,
    parts,
    theme: themes[ 0 ] ?? 'light',
  });
  console.log(file);
  if (why)
    console.error(
      `vellum: ${ why }${ isLast ? '; this is the last good drawing' : '' }`,
    );
  if (letters < READABLE_PX)
    console.error(
      `vellum: its words are ${ letters } px high, too small to read: take one section or part`,
    );
};
const READABLE_PX = 10;

const kept = async (name: string) => {
  const drawings = await call<KeptDrawing[]>(blueprintApi(name, 'kept'));
  console.log(
    drawings
      .map(
        ({ at, name: which, parts }) =>
          `${ which }: ${ parts === undefined ? 'broken' : countOf(parts) }, from ${ at } — ${ BLUEPRINT } ${ name } give-back ${ which }`,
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
    FLAGS.every(
      (one) => one === 'as' || one === 'edit' || flags[ one ] === undefined,
    )
  )
    throw new Error(`${ verb } ${ rest[ 0 ] ?? '' }: to what?`);
};

/** an id goes in as it was printed, `b4~k3f9`; where a mark says nothing it is left off */
const withPlainIds = (verb: string | undefined, words: string[]) =>
  // the theme may stand before or after the part
  verb === 'picture'
    ? words.map((word) => readMarked(word).id)
    : [ 'dig', 'tidy' ].includes(verb ?? '') ||
        (verb === 'comments' && words[ 0 ] === 'open')
      ? words.map((word, index) =>
          index === (verb === 'comments' ? 1 : 0) ? readMarked(word).id : word,
        )
      : words;

/** the part an edit is about, and how it stood when its writer saw it */
const partOf = (word: string) => {
  const { id, saw } = readMarked(word);

  return { part: id, saw };
};

/** `b1.right25` as the two fields it is */
const endOf = (end: 'from' | 'to', word: string | undefined) => {
  if (word === undefined) return {};
  const { at, part = word, said = '' } = readEndWord(word) ?? {};
  const { id } = readMarked(part);
  if (part !== word && at === undefined) throw new Error(noPlace(id, said));

  return { [ end ]: id, ...(at ? { [ `${ end }At` ]: at } : {}) };
};

/** a new part has none as it is */
const worn = (value: string | undefined) =>
  value === 'none' ? undefined : value;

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
          part: {
            ...endOf('from', from),
            ...endOf('to', to),
            colour: worn(flags.colour),
            line:   worn(flags.line),
            text:   textOf(words),
          },
        };
      }
      const [ at, ...words ] = PLACE.test(more[ 0 ] ?? '')
        ? more
        : [ undefined, ...more ];

      return {
        does: 'add',
        kind: first,
        part: {
          at:          at === undefined ? undefined : pairOf(at),
          screen:      flags.screen,
          colour:      worn(flags.colour),
          in:          flags.in,
          description: flags.about,
          letters:     worn(flags.letters),
          level:       flags.level === undefined ? undefined : isYes(flags.level),
          look:        worn(flags.look),
          size:        flags.size === undefined ? undefined : pairOf(flags.size),
          text:        words.join(' '),
        },
      };
    }
    case 'change': {
      const {
        about,
        as: _as,
        edit: _edit,
        from,
        level,
        size,
        to,
        ...others
      } = flags;
      const text = textOf(more);
      const set = Object.fromEntries(
        Object.entries(others).map(([ field, value ]) => [
          field,
          value === 'none' ? null : value,
        ]),
      );

      return {
        does: 'change',
        ...partOf(first),
        set:  {
          ...set,
          ...endOf('from', from),
          ...endOf('to', to),
          ...(about === undefined
            ? {}
            : { description: about === 'none' ? null : about }),
          ...(level === undefined
            ? {}
            : { level: level === 'none' ? null : isYes(level) }),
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
        ...partOf(first),
      };
    }
    case 'delete':
      return { does: 'delete', ...partOf(first) };
    case 'tidy':
      return { does: 'tidy', part: first === '' ? undefined : first };
    case 'free':
      if (first === '') throw new Error('free: which part? or all');

      return { does: 'free', ...(first === 'all' ? {} : partOf(first)) };
    case 'undo':
      return { does: 'undo', edit: first === '' ? undefined : first };
    case 'redo':
      return { does: 'redo' };
    default:
      throw new Error(`${ BLUEPRINT } has no ${ verb } — vellum --help`);
  }
};

const edit = async (name: string, verb: string, asked: Asked) => {
  const what = typeof asked.part === 'string' ? asked.part : name;
  const { parts: before } = await drawingNow(name);
  const landed = await callUntil<Landed>(
    blueprintApi(name, 'edit'),
    asked,
    waitFor,
    (error) =>
      console.error(
        `vellum: ${ error.message }. ${ error.held ? 'your edit waits for him' : 'trying again' } for ${ waitFor(error) / 1000 } s`,
      ),
  ).catch((error: unknown): Landed => {
    if (error instanceof InputError) throw error;
    if (error instanceof NotNowError)
      return { is: 'not now', why: error.message };

    return { is: 'unknown', why: (error as Error).message };
  });

  switch (landed.is) {
    case 'saved': {
      const { also, edit: id, part } = landed;
      const now = await drawingNow(name);
      const { parts } = now;
      const his =
        verb === 'tidy' ? hisIn(now, asked.part as string | undefined) : '';
      if (part === undefined && also.length === 0) {
        console.log(
          verb === 'free'
            ? `nothing is pinned in ${ what }, and no arrow's end has a place there`
            : verb === 'dig'
              ? `${ what } holds all of it already`
              : `${ what } is tidy already${ verb === 'tidy' && parts ? faultsNear(before, parts, asked.part as string | undefined) : '' }${ his }`,
        );

        return landed;
      }
      // a mark is for what its writer read, and the server alone knows that
      const marked = (one: string) => landed.marks?.[ one ] ?? one;
      // a tidy of a large drawing moves hundreds
      const more =
        also.length > MANY_IDS
          ? countOf(also.length)
          : also.map(marked).join(' ');
      const which = [ part && marked(part), more ].filter(Boolean).join(' with ');
      // what a step back made or took away
      const isGone =
        (verb === 'undo' || verb === 'redo') &&
        part !== undefined &&
        parts !== undefined &&
        !parts.has(part);
      const was = part === undefined ? undefined : before?.get(part);
      const is = part === undefined ? undefined : parts?.get(part);
      const isLoose = isPlaced(was) && was.pin && isPlaced(is) && !is.pin;
      console.log(
        `${ which } ${ isGone ? 'gone again' : DONE[ verb ] }${ verb === 'move' && isLoose ? ' and no longer pinned' : '' }, edit ${ id }${ parts ? faultsNear(before, parts, part) : '' }${ his }${ landed.now === undefined ? '' : `. it held more than you had read, and now it is ${ landed.now }` }`,
      );

      return landed;
    }
    case 'refused':
      throw new InputError(`not saved: ${ landed.why }`);
    case 'not now':
      console.log(
        `not now, edit ${ asked.id }: ${ landed.why }. nothing was saved; once that is over, run it again with --edit ${ asked.id }`,
      );
      process.exitCode = 4;

      return landed;
    case 'unknown':
      console.log(
        `unknown, edit ${ asked.id }: ${ landed.why }. run it again with --edit ${ asked.id }`,
      );
      process.exitCode = 3;

      return landed;
    default:
      return landed satisfies never;
  }
};

/** so long an edit waits for a file that nobody can write */
const NOT_NOW_MS = 10_000;
/** and so long for dima to let go of a part */
const HELD_MS = 60_000;
const waitFor = ({ held }: NotNowError) => (held ? HELD_MS : NOT_NOW_MS);

interface Asked {
  by?:   string | undefined;
  id:    string;
  part?: unknown;
}

const DONE: Record<string, string> = {
  add:    'added',
  change: 'changed',
  delete: 'deleted',
  dig:    'dug',
  free:   'free',
  move:   'moved',
  tidy:   'laid out anew',
  redo:   'as before the undo',
  undo:   'back',
};
const MANY_IDS = 12;

const linkTo = (name: string, part?: string) =>
  `${ origin }${ blueprintPath(name, part) }`;

/** any other word goes as it is, and the server refuses it by the field's name */
const isYes = (word: string) => word === 'yes' || word;

const countOf = (parts: number) => `${ parts } ${ parts === 1 ? 'part' : 'parts' }`;

/** a word that is meant as a place, a mistyped one too: that one is refused by its name */
/** and neither «3x faster» nor «1,000 users» */
const PLACE = /^-?[\d.]+[,;x]-?(?!0\d)[\d.]+$/u;

/** `40,80`; what is no pair of numbers goes as it is, and is refused by its name */
const pairOf = (text: string) =>
  /^-?\d+,-?\d+$/u.test(text) ? text.split(',').map(Number) : text;

const textOf = (words: readonly string[]) =>
  words.length > 0 ? words.join(' ') : undefined;

/** short to read back and to type; a blueprint has some thousand edits at most, of 2 billion ids */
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
    if (flag === 'ask') {
      flags.ask = '';
      continue;
    }
    const value = args[ at + 1 ];
    if (!flag || value === undefined)
      throw new Error(
        flag
          ? `${ arg } needs a value`
          : `no ${ arg } — vellum --help; words that start with -- go after a --`,
      );
    flags[ flag ] = flag === 'in' ? readMarked(value).id : value;
    at += 1;
  }

  return { flags, words };
};
const FLAGS = [
  'about',
  'as',
  'ask',
  'screen',
  'colour',
  'edit',
  'from',
  'in',
  'letters',
  'level',
  'line',
  'look',
  'pick',
  'size',
  'to',
] as const;
/** what goes with words, and never with a part */
const SPOKEN: readonly (typeof FLAGS)[ number ][] = [ 'ask', 'pick' ];
const WORDED: readonly (typeof FLAGS)[ number ][] = [
  'about',
  'as',
  'colour',
  'edit',
  'in',
  'letters',
  'size',
];
/** the flags of each verb, and how many words after it when they are counted; the server knows which fields a changed part has */
const TAKEN: Record<
  string,
  { flags: readonly (typeof FLAGS)[ number ][]; words?: number }
> = {
  add:           { flags: FLAGS.filter((one) => !SPOKEN.includes(one)) },
  'add arrow':   { flags: [ 'as', 'colour', 'edit', 'line' ] },
  'add screen':  { flags: [ 'about', 'as', 'screen', 'edit', 'in', 'size' ] },
  'add box':     { flags: [ ...WORDED, 'look' ] },
  'add circle':  { flags: WORDED },
  'add section': { flags: [ ...WORDED, 'level' ] },
  'add text':    { flags: WORDED },
  check:         { flags: [], words: 0 },
  change:        {
    flags: FLAGS.filter((one) => !SPOKEN.includes(one) && one !== 'in'),
  },
  comments:         { flags: [ 'as', 'ask', 'in', 'pick' ] },
  delete:           { flags: [ 'as', 'edit' ], words: 1 },
  dig:              { flags: [ 'as', 'edit' ], words: 2 },
  draw:             { flags: [], words: 2 },
  free:             { flags: [ 'as', 'edit' ], words: 1 },
  'give-back':      { flags: [], words: 1 },
  kept:             { flags: [], words: 0 },
  picture:          { flags: [], words: 2 },
  move:             { flags: [ 'as', 'edit', 'in' ], words: 2 },
  new:              { flags: [], words: 1 },
  redo:             { flags: [ 'as', 'edit' ], words: 0 },
  rename:           { flags: [], words: 1 },
  'rename-deleted': { flags: [], words: 1 },
  tidy:             { flags: [ 'as', 'edit' ], words: 1 },
  undo:             { flags: [ 'as', 'edit' ], words: 1 },
  wait:             { flags: [ 'as' ], words: 0 },
};
type Flags = Partial<Record<(typeof FLAGS)[ number ], string>>;
