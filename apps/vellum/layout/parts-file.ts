import {
  COLOURS,
  kindInOurs,
  LETTER_SIZES,
  MOST_LETTERS,
  MOST_SCREEN,
  noPlace,
  partId,
  readEndWord,
  readMarked,
} from '../wire/index.ts';
import type {
  Arrow,
  Colour,
  EndPlace,
  Kind,
  LetterSize,
} from '../wire/index.ts';

/**
 * A parts file: a drawing as an agent writes it by hand, a line a part, with no place and no size.
 *
 *   section designer down: the designer
 *     box asks: writes the questions
 *     card log: the log\nevery word you say
 *   next
 *   circle look green large: look again
 *   level store: the store
 *     box log: a line a word
 *   asks -> look red: one command
 *   asks.right25 -> log.top
 *
 * A part with no words of its own goes by its name. What stands further in sits in the section above it. Parts stand in the order of their lines, side by side, or with
 * `down` one under the other, and `next` begins a new row or column. An arrow may say where on a part it ends, on a side and how far along it in percent, or on its `centre`. Behind its name a part may have a colour and a size of letters, and an arrow a colour. A `level` is a section that opens and closes: what it holds is away until dima opens it, and `about` under a part says more of it. `down` alone on the first line turns the whole drawing.
 */

/** what it says, or its first wrong line */
export const readPartsFile = (
  text: string,
  /** it is dug into a level that is there: `gone b4` takes a part of it away */
  isDig = false,
): PartsFile | { refused: string } => {
  const root: Tree = { flow: 'across', rows: [[]] };
  const names = new Map<string, number>();
  const arrows: Named[] = [];
  const abouts: Said[] = [];
  const gone: Said[] = [];
  /** the sections the line may sit in, the innermost last, each with how far in its parts stand */
  let open: { in: number | undefined; tree: Tree }[] = [{ in: 0, tree: root }];
  const lines = text.split(/\r?\n/u);
  const marks = new Map<string, string[]>();
  /** an id as it was printed, `b4~k3f9`, means that part */
  const plain = (name: string) => {
    if (!isDig) return name;
    const { id, saw } = readMarked(name);
    if (saw !== undefined) marks.set(id, [ ...(marks.get(id) ?? []), saw ]);

    return id;
  };
  const refused = (index: number, why: string) => ({
    refused: `line ${ index + 1 }, «${ (lines[ index ] ?? '').trim().slice(0, 60) }»: ${ why }`,
  });

  for (const [ index, line ] of lines.entries()) {
    const said = line.trim();
    if (said === '') continue;
    const far = line.length - line.trimStart().length;
    const apart = placeApart(said);
    if (apart !== undefined) return refused(index, apart);
    const arrow = ARROW.exec(said)?.groups;
    if (arrow) {
      const { colour: said, from = '', sign = '', to = '', words } = arrow;
      const kind = LINES[ sign as keyof typeof LINES ];
      const colour = COLOURS.find((one) => one === said);
      if (said !== undefined && !colour)
        return refused(index, `«${ said }» is no colour: ${ COLOURS.join(', ') }`);
      arrows.push({
        from,
        index,
        to,
        ...(colour ? { colour } : {}),
        ...(kind ? { line: kind } : {}),
        ...(words ? { text: wordsOf(words) } : {}),
      });
      continue;
    }

    const note = NOTE.exec(said)?.groups;
    if (note) {
      const { name = '', words, what } = note;
      if (what === 'gone' && !isDig)
        return refused(index, 'a new drawing has nothing that could go');
      if (what === 'about' ? !words : words !== undefined)
        return refused(
          index,
          what === 'about'
            ? 'it says nothing about it: «about name: its words»'
            : '«gone b4» takes no words',
        );
      if ((words ?? '').length > MOST_LETTERS)
        return refused(index, tooMany(words ?? ''));
      (what === 'about' ? abouts : gone).push({
        index,
        name: plain(name),
        text: wordsOf(words ?? ''),
      });
      continue;
    }

    // a section takes the line right under it only when that one stands further in than itself
    while (
      open.length > 1 &&
      far < (open.at(-1)?.in ?? 1 + (open.at(-2)?.in ?? 0))
    )
      open = open.slice(0, -1);
    const here = open.at(-1);
    if (!here) break;
    here.in ??= far;
    if (far !== here.in)
      return refused(
        index,
        'it stands as far in as no line above it: only what sits in a section stands further in',
      );
    const { tree } = here;
    if (said === 'next') {
      if (tree.rows.at(-1)?.length !== 0) tree.rows.push([]);
      continue;
    }
    if (
      (said === 'down' || said === 'across') &&
      tree === root &&
      names.size === 0
    ) {
      root.flow = said;
      continue;
    }
    const part = PART.exec(said)?.groups;
    const called = kindInOurs(part?.kind ?? '');
    const kind = Object.hasOwn(KINDS, called)
      ? KINDS[ called as keyof typeof KINDS ]
      : undefined;
    if (!part || !kind)
      return refused(
        index,
        `no part and no arrow: a part is «box name: its words», of ${ Object.keys(KINDS).join(', ') }; an arrow is «one -> other: its words», of ${ Object.keys(LINES).join(', ') }; more of a part is «about name: its words»`,
      );
    const more = part.more ?? '';
    // a screen's file is all that stands behind its name
    const screen = /^\S*\//u.test(more) ? more : undefined;
    const worn =
      screen === undefined
        ? wornIn(more)
        : { colour: undefined, flow: undefined };
    if (typeof worn === 'string')
      return refused(
        index,
        kind === 'screen'
          ? NO_SCREEN
          : `«${ worn }» says nothing of a ${ part.kind }: behind its name stands a colour, ${ COLOURS.join(', ') }, and a size of letters, ${ LETTER_SIZES.join(' or ') }, one of each`,
      );
    const { colour, flow, letters } = worn;
    const name = plain(part.name ?? '');
    const { words = name } = part;
    const before = names.get(name);
    if (before !== undefined)
      return refused(index, `line ${ before + 1 } has the name ${ name } already`);
    if (flow && kind !== 'section')
      return refused(index, `only a section goes ${ flow }`);
    if ((screen === undefined) === (kind === 'screen'))
      return refused(
        index,
        kind === 'screen' ? NO_SCREEN : `a ${ part.kind } shows no screen`,
      );
    if (screen !== undefined && screen.length > MOST_SCREEN)
      return refused(
        index,
        `the name of a screen has at most ${ MOST_SCREEN } letters, and this one has ${ screen.length }`,
      );
    if (words.length > MOST_LETTERS) return refused(index, tooMany(words));
    names.set(name, index);
    const item: Item = {
      index,
      kind,
      name,
      text: wordsOf(words),
      ...(part.words !== undefined ? {} : { isByName: true }),
      ...(screen === undefined ? {} : { screen }),
      ...(colour ? { colour } : {}),
      ...(letters ? { letters } : {}),
      ...(part.kind === 'card' || part.kind === 'pill'
        ? { look: part.kind }
        : {}),
      ...(part.kind === 'level' ? { isLevel: true } : {}),
    };
    tree.rows.at(-1)?.push(item);
    if (kind !== 'section') continue;
    item.inner = { flow: flow === 'down' ? 'down' : 'across', rows: [[]] };
    open.push({ in: undefined, tree: item.inner });
  }
  if (names.size === 0 && !isDig) return { refused: 'it holds no part' };

  for (const { index, name } of abouts)
    if (!names.has(name) && !isDig)
      return refused(index, `no part has the name ${ name }`);

  /** a name may have a dot in it, so it is one that is there before it is a part and a place */
  const endOf = (word: string): { at?: EndPlace; name: string } | string => {
    const end = names.has(word) ? undefined : readEndWord(word);
    if (!end) return { name: plain(word) };
    const name = isDig ? readMarked(end.part).id : end.part;
    if (!names.has(name) && !(isDig && partId.safeParse(name).success))
      return { name: plain(word) };

    return end.at === undefined
      ? noPlace(name, end.said)
      : { at: end.at, name: plain(end.part) };
  };

  for (const arrow of arrows) {
    const { index, text = '' } = arrow;
    if (text.length > MOST_LETTERS) return refused(index, tooMany(text));
    const [ start, stop ] = [ endOf(arrow.from), endOf(arrow.to) ];
    if (typeof start === 'string') return refused(index, start);
    if (typeof stop === 'string') return refused(index, stop);
    const [ from, to ] = [ start.name, stop.name ];
    Object.assign(arrow, {
      from,
      to,
      ...(start.at ? { fromAt: start.at } : {}),
      ...(stop.at ? { toAt: stop.at } : {}),
    });
    const lost = [ from, to ].find((name) => !names.has(name));
    // dug, it may end on a part the drawing has already
    if (lost !== undefined && !isDig)
      return refused(index, `no part has the name ${ lost }`);
    if (from === to)
      return refused(index, 'an arrow to its own part shows nothing');
  }

  return { abouts, arrows, gone, marks, root };
};

/** how each part of the drawing that a dig names stood when its writer saw it, where that is said */
export const marksIn = (
  text: string,
): ReadonlyMap<string, readonly string[]> => {
  const file = readPartsFile(text, true);

  return 'refused' in file ? new Map() : file.marks;
};

/** what the first word of a line may be, and what it draws */
const KINDS = {
  screen:  'screen',
  box:     'box',
  card:    'box',
  circle:  'circle',
  level:   'section',
  pill:    'box',
  section: 'section',
  text:    'text',
} as const satisfies Record<string, Kind>;
const LINES = {
  '->':  undefined,
  '..>': 'dashed',
  '--':  'plain',
  '<->': 'two-way',
} as const satisfies Record<string, Arrow[ 'line' ]>;
const NOTE = /^(?<what>about|gone) +(?<name>[^\s:]+)(?:: *(?<words>.*))?$/u;
const ARROW =
  /^(?<from>[^\s:]+) +(?<sign>->|\.\.>|--|<->) +(?<to>[^\s:]+?)(?: +(?<colour>[^\s:]+))?(?:: *(?<words>.*))?$/u;
/** `x.right 25 -> y`: as its file has it, and no word here; what to write for it */
const placeApart = (line: string) => {
  const words = line.split(':', 1).join().split(/ +/u);
  if (!words.some((word) => Object.hasOwn(LINES, word))) return undefined;
  const at = words.findIndex(
    (word, index) =>
      /\.(?:top|right|bottom|left)$/u.test(word) &&
      /^\d[\d.,]*%?$/u.test(words[ index + 1 ] ?? ''),
  );
  if (at < 0) return undefined;
  const end = `${ words[ at ] }${ Number.parseInt(words[ at + 1 ] ?? '', 10) }`;
  const { at: place, part = '', said = '' } = readEndWord(end) ?? {};

  return place
    ? `a place is one word with its part: ${ end }`
    : noPlace(part, said);
};
const PART =
  /^(?<kind>[a-z]+) +(?<name>[^\s:]+)(?: +(?<more>[^:]+?))?(?:: *(?<words>.*))?$/u;

const NO_SCREEN =
  'a screen says which one it shows: «screen name design/file.dc.html: its words»';

/** what stands behind a part's name, each word at most once of its kind; or the word that says nothing */
const wornIn = (more: string): Worn | string => {
  const worn: Worn = {};

  for (const word of more.split(/\s+/u)) {
    if (word === '') continue;
    const colour = COLOURS.find((one) => one === word);
    const letters = LETTER_SIZES.find((one) => one === word);
    const flow = ([ 'across', 'down' ] as const).find((one) => one === word);
    if (colour && !worn.colour) worn.colour = colour;
    else if (letters && !worn.letters) worn.letters = letters;
    else if (flow && !worn.flow) worn.flow = flow;
    else return word;
  }

  return worn;
};

interface Worn {
  colour?:  Colour | undefined;
  flow?:    'across' | 'down' | undefined;
  letters?: LetterSize | undefined;
}

const tooMany = (words: string) =>
  `its words are ${ words.length } letters, and one part holds ${ MOST_LETTERS }`;

/** the screens of designs a parts file names, so what is known of each can be looked up before it is drawn */
export const screensNamedIn = (text: string, isDig = false) => {
  const file = readPartsFile(text, isDig);
  const named = ({ rows }: Tree): string[] =>
    rows
      .flat()
      .flatMap(({ screen, inner }) => [
        ...(screen === undefined ? [] : [ screen ]),
        ...(inner ? named(inner) : []),
      ]);

  return 'refused' in file ? [] : named(file.root);
};

/** `\n` typed as two letters begins a new line */
const wordsOf = (typed: string) =>
  typed.trim().replaceAll(String.raw`\n`, '\n');

export interface PartsFile {
  /** more words on a part, for the panel */
  abouts: Said[];
  arrows: Named[];
  gone:   Said[];
  /** the marks that stood behind ids */
  marks:  ReadonlyMap<string, readonly string[]>;
  root:   Tree;
}

interface Said {
  index: number;
  name:  string;
  text:  string;
}

interface Named extends Omit<Arrow, 'from' | 'to'> {
  /** the name of a part */
  from:  string;
  /** its line in the file, from 0 */
  index: number;
  to:    string;
}
export interface Tree {
  /** side by side, or one under the other */
  flow: 'across' | 'down';
  /** or columns, when it goes down */
  rows: Item[][];
}
export interface Item {
  screen?:   string;
  colour?:   Colour;
  index:     number;
  /** what a section holds */
  inner?:    Tree;
  /** it was given no words, so its name is all it says */
  isByName?: boolean;
  isLevel?:  boolean;
  kind:      Exclude<Kind, 'arrow'>;
  letters?:  LetterSize;
  look?:     'card' | 'pill';
  name:      string;
  text:      string;
}
