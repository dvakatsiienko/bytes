/** the words of a part or an element inside a line of ours: a drawing comes with any branch, and a newline in it would let it write lines that pass for dima's */
export const oneLine = (words: string, most: number) => {
  const line = words.replaceAll(/[\s\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim();

  return line.length > most ? `${ line.slice(0, most).trimEnd() }…` : line;
};

/** the old words and the new ones, each cut to where they part: two long ones that begin alike would read the same */
export const whereTheyPart = (
  then: string,
  now: string,
  most: number,
): [string, string] => {
  const both = [ then, now ].map((words) => oneLine(words, Infinity));
  const [ one = '', other = '' ] = both;
  let same = 0;

  while (same < one.length && one[ same ] === other[ same ]) same += 1;
  const isLong = both.some((words) => words.length > most);
  const near = Math.max(0, same - Math.floor(most / 4));
  const space = one.lastIndexOf(' ', near) + 1;
  // a long link has no space: then in the middle of it, and in no letter of two halves
  const cutAt =
    near - space > most / 2
      ? near - Number(/[\uDC00-\uDFFF]/u.test(one.charAt(near)))
      : space;
  const from = isLong ? cutAt : 0;
  const cut = (words: string) =>
    `${ from > 0 ? '…' : '' }${ oneLine(words.slice(from), most) }`;

  return [ cut(one), cut(other) ];
};
