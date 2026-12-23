/** the words of a part or an element inside a line of ours: a drawing comes with any branch, and a newline in it would let it write lines that pass for dima's */
export const oneLine = (words: string, most: number) => {
  const line = words.replaceAll(/[\s\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim();

  return line.length > most ? `${ line.slice(0, most).trimEnd() }…` : line;
};
