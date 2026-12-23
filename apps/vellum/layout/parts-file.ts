import { MOST_LETTERS } from '../wire/index.ts';
import type { Arrow, Kind } from '../wire/index.ts';

/**
 * A parts file: a drawing as an agent writes it by hand, a line a part, with no place and no size.
 *
 *   section designer down: the designer
 *     box asks: writes the questions
 *     card log: the log\nevery word you say
 *   next
 *   circle look: look again
 *   asks -> look: one command
 *
 * A part with no words of its own goes by its name. What stands further in sits in the section above it. Parts stand in the order of their lines, side by side, or with
 * `down` one under the other, and `next` begins a new row or column. `down` alone on the first line turns the whole drawing.
 */

/** what it says, or its first wrong line */
export const readPartsFile = (
  text: string,
): PartsFile | { refused: string } => {
  const root: Tree = { flow: 'across', rows: [[]] };
  const names = new Map<string, number>();
  const arrows: Named[] = [];
  /** the sections the line may sit in, the innermost last, each with how far in its parts stand */
  let open: { in: number | undefined; tree: Tree }[] = [{ in: 0, tree: root }];
  const lines = text.split(/\r?\n/u);
  const refused = (index: number, why: string) => ({
    refused: `line ${ index + 1 }, «${ (lines[ index ] ?? '').trim().slice(0, 60) }»: ${ why }`,
  });

  for (const [ index, line ] of lines.entries()) {
    const said = line.trim();
    if (said === '') continue;
    const far = line.length - line.trimStart().length;
    const arrow = ARROW.exec(said)?.groups;
    if (arrow) {
      const { from = '', sign = '', to = '', words } = arrow;
      const kind = LINES[ sign as keyof typeof LINES ];
      arrows.push({
        from,
        index,
        to,
        ...(kind ? { line: kind } : {}),
        ...(words ? { text: wordsOf(words) } : {}),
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
    const kind =
      part?.kind !== undefined && Object.hasOwn(KINDS, part.kind)
        ? KINDS[ part.kind as keyof typeof KINDS ]
        : undefined;
    if (!part || !kind)
      return refused(
        index,
        `no part and no arrow: a part is «box name: its words», of ${ Object.keys(KINDS).join(', ') }; an arrow is «one -> other: its words», of ${ Object.keys(LINES).join(', ') }`,
      );
    const { board, flow, name = '', words = name } = part;
    const before = names.get(name);
    if (before !== undefined)
      return refused(index, `line ${ before + 1 } has the name ${ name } already`);
    if (flow && kind !== 'section')
      return refused(index, `only a section goes ${ flow }`);
    if ((board === undefined) === (kind === 'board'))
      return refused(
        index,
        kind === 'board'
          ? 'a board says which one it shows: «board name job/file.dc.html: its words»'
          : `a ${ part.kind } shows no board`,
      );
    if (words.length > MOST_LETTERS) return refused(index, tooMany(words));
    names.set(name, index);
    const item: Item = {
      index,
      kind,
      name,
      text: wordsOf(words),
      ...(board === undefined ? {} : { board }),
      ...(part.kind === 'card' || part.kind === 'pill'
        ? { look: part.kind }
        : {}),
    };
    tree.rows.at(-1)?.push(item);
    if (kind !== 'section') continue;
    item.inner = { flow: flow === 'down' ? 'down' : 'across', rows: [[]] };
    open.push({ in: undefined, tree: item.inner });
  }
  if (names.size === 0) return { refused: 'it holds no part' };

  for (const { from, index, text = '', to } of arrows) {
    if (text.length > MOST_LETTERS) return refused(index, tooMany(text));
    const lost = [ from, to ].find((name) => !names.has(name));
    if (lost !== undefined)
      return refused(index, `no part has the name ${ lost }`);
    if (from === to)
      return refused(index, 'an arrow to its own part shows nothing');
  }

  return { arrows, root };
};

/** what the first word of a line may be, and what it draws */
const KINDS = {
  board:   'board',
  box:     'box',
  card:    'box',
  circle:  'circle',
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
const ARROW =
  /^(?<from>[^\s:]+) +(?<sign>->|\.\.>|--|<->) +(?<to>[^\s:]+?)(?:: *(?<words>.*))?$/u;
const PART =
  /^(?<kind>[a-z]+) +(?<name>[^\s:]+)(?: +(?:(?<flow>down|across)|(?<board>[^\s:]+\/[^:]+?)))?(?:: *(?<words>.*))?$/u;

const tooMany = (words: string) =>
  `its words are ${ words.length } letters, and one part holds ${ MOST_LETTERS }`;

/** the design boards a parts file names, so what is known of each can be looked up before it is drawn */
export const boardsNamedIn = (text: string) => {
  const file = readPartsFile(text);
  const named = ({ rows }: Tree): string[] =>
    rows
      .flat()
      .flatMap(({ board, inner }) => [
        ...(board === undefined ? [] : [ board ]),
        ...(inner ? named(inner) : []),
      ]);

  return 'refused' in file ? [] : named(file.root);
};

/** `\n` typed as two letters begins a new line */
const wordsOf = (typed: string) =>
  typed.trim().replaceAll(String.raw`\n`, '\n');

export interface PartsFile {
  arrows: Named[];
  root:   Tree;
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
  board?: string;
  index:  number;
  /** what a section holds */
  inner?: Tree;
  kind:   Exclude<Kind, 'arrow'>;
  look?:  'card' | 'pill';
  name:   string;
  text:   string;
}
