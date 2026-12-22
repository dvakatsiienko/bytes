/**
 * What `wait` prints, cut for the Monitor that reads it: that one drops the end
 * of a line past 500 characters and of a print past 3,000. So a long print goes
 * out in parts, cut between two items (an answer, a comment), and a long line is
 * folded the way a shell reads it, with a `\` at its end. It also drops whole
 * prints past a dozen in a row (13 to 15 of 15 never came, 2026-12-22), so
 * what is longer than that is left to the last line, which prints it all.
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

  for (const line of item.split('\n').flatMap(folded)) {
    const last = pieces.at(-1);
    if (last === undefined) pieces.push(line);
    else if (last.length + line.length + 1 <= ROOM)
      pieces[ pieces.length - 1 ] = `${ last }\n${ line }`;
    else pieces.push(`${ GOES_ON }\n${ line }`);
  }

  return pieces;
};

const folded = (line: string): string[] => {
  if (isShort(line)) return [ line ];
  const space = line.lastIndexOf(' ', LINE);
  const indent = /^ */u.exec(line)?.[ 0 ] ?? '';
  // a word longer than a line is cut where the line ends
  const at = space > indent.length ? space + 1 : wholeLetter(line, LINE);

  return [ `${ line.slice(0, at) }\\`, ...folded(line.slice(at)) ];
};

/** an emoji is two units long, and half of one is no letter */
const wholeLetter = (line: string, at: number) =>
  /[\uD800-\uDBFF]/.test(line[ at - 1 ] ?? '') ? at - 1 : at;

const isShort = (line: string) => line.length <= LINE;

const LINE = 460;
/** a part's own first line comes on top */
const ROOM = 2750;
const PARTS = 8;
const GOES_ON = '(the one above goes on)';
