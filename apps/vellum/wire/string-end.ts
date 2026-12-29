/**
 * Where the json string that begins at `from` ends, its last quote taken in; one that never does is told by where it breaks off. By hand and not
 * by a pattern: a pattern with a choice at each letter runs out of stack on a string of some megabytes, and any branch can bring one.
 */
export const stringEnd = (
  text: string,
  from: number,
): { end: number; isClosed: boolean } => {
  let at = from + 1;

  while (at < text.length) {
    const sign = text[ at ];
    if (sign === '"') return { end: at + 1, isClosed: true };
    if (sign === '\\') {
      // no json escapes the end of a line, so the string breaks off there
      if (/^[\n\r\u2028\u2029]?$/u.test(text[ at + 1 ] ?? ''))
        return { end: at, isClosed: false };
      at += 1;
    }
    at += 1;
  }

  return { end: at, isClosed: false };
};
