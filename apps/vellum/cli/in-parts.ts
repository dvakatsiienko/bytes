/**
 * What `wait` prints, cut for the Monitor that reads it: that one drops the end
 * of a line past 500 characters and of a print past 3,000. So a long print goes
 * out in parts, cut between two items (an answer, a comment), and a long line is
 * folded the way a shell reads it, with a `\` at its end. It takes few prints
 * in a row (`say.ts`), so what is longer than that is left to the last line,
 * which prints it all.
 */
export const inParts = (items: readonly string[], lastLine?: string) => {
  const whole = items.join('\n');
  if (whole.length <= ROOM && whole.split('\n').every(isShort)) return [ whole ];
  const parts: string[][] = [];
  let size = Infinity;

  for (const piece of [ ...items, ...(lastLine ? [ lastLine ] : []) ].flatMap(
    piecesOf,
  )) {
    if (size + piece.length + 1 > ROOM) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1)?.push(piece);
    size += piece.length + 1;
  }

  if (parts.length === 1) return [ parts.flat().join('\n') ];
  const left = parts.splice(PARTS - (parts.length > PARTS ? 1 : 0));
  if (left.length > 0)
    parts.push([
      'too long for here, the rest is only in this call:',
      ...(lastLine ? piecesOf(lastLine) : []),
    ]);

  return parts.map((pieces, index) =>
    [ `part ${ index + 1 } of ${ parts.length }`, ...pieces ].join('\n'),
  );
};

/** an item with its long lines folded; one longer than a part is cut between two lines, and says that it goes on */
const piecesOf = (item: string) => {
  const pieces: string[] = [];

  for (const line of item.split('\n').flatMap((one) => folded(one))) {
    const last = pieces.at(-1);
    if (last === undefined) pieces.push(line);
    else if (last.length + line.length + 1 <= ROOM)
      pieces[ pieces.length - 1 ] = `${ last }\n${ line }`;
    else pieces.push(`${ GOES_ON }\n${ line }`);
  }

  return pieces;
};

/** what goes on stands further in: else words from a branch could choose what a line of vellum's own begins with */
const folded = (line: string): string[] => {
  const lines: string[] = [];
  const indent = /^ {0,40}/u.exec(line)?.[ 0 ] ?? '';
  // the same for every piece, whatever spaces the words have: each takes some of them along, so there is an end
  const further = `${ indent }${ FURTHER }`;
  let now = line;
  let least = indent.length;

  while (!isShort(now)) {
    const space = now.lastIndexOf(' ', LINE);
    // a word longer than a line is cut where the line ends
    const at = space > least ? space + 1 : wholeLetter(now, LINE);
    lines.push(`${ now.slice(0, at) }\\`);
    now = `${ further }${ now.slice(at) }`;
    least = further.length;
  }

  return [ ...lines, now ];
};

/** an emoji is two units long, and half of one is no letter */
const wholeLetter = (line: string, at: number) =>
  /[\uD800-\uDBFF]/.test(line[ at - 1 ] ?? '') ? at - 1 : at;

const isShort = (line: string) => line.length <= LINE;

const LINE = 460;
const FURTHER = '    ';
/** a part's own first line comes on top */
const ROOM = 2750;
const PARTS = 8;
const GOES_ON = '(the one above goes on)';
