/** where a text stops being json, said the way a person looks for it and never in the engine's words; nothing when no line is known */
export const slipIn = (
  text: string,
  error: unknown,
  /** the wrong line, for a file whose lines say more than the engine: from 1, 0 when none does */
  lineIn: (lines: readonly string[]) => number = () => 0,
) => {
  const lines = text.split('\n');
  const marked = lines.findIndex((line) => MERGE_MARK.test(line));
  if (marked >= 0) return `line ${ marked + 1 }: a merge left its marks here`;
  const line = lineIn(lines) || lineOf(lines, error);

  return line > 0 ? `line ${ line } is no json` : undefined;
};

const lineOf = (lines: readonly string[], error: unknown) => {
  const message = error instanceof Error ? error.message : '';
  // a cut text goes wrong behind its last word, where there is nothing to look at
  const last = lines.findLastIndex((line) => line.trim() !== '') + 1;

  return message.startsWith('Unexpected end')
    ? last
    : Math.min(last, Number(PLACE.exec(message)?.groups?.line ?? 0));
};

const MERGE_MARK = /^(?:<{7}|={7}|>{7})(?: |$)/u;
/** at the end alone: before it the engine may quote the file, and the file may hold such words itself */
const PLACE = /\(line (?<line>\d+) column \d+\)$/u;
