import type { z } from 'zod';

import { inOurNames } from '../../wire/index.ts';

/**
 * The lines of a log's files, in order, an id that is there twice once. A line
 * a crash cut short, or one from a newer version, is stepped over and named.
 */
export const parseLines = <Line extends { id: string }>(
  files: readonly FileText[],
  schema: z.ZodType<Line>,
) => {
  const seen = new Set<string>();
  const messages: Line[] = [];
  const broken: string[] = [];
  const lines = files.flatMap(({ name, text }) =>
    text
      .split('\n')
      .map((line, index) => ({ line, place: `${ name } line ${ index + 1 }` })),
  );

  for (const { line, place } of lines) {
    if (line.trim() === '') continue;
    const message = messageOf(line, schema);
    if (!message) broken.push(place);
    else if (!seen.has(message.id)) {
      seen.add(message.id);
      messages.push(message);
    }
  }

  return { broken, messages };
};

const messageOf = <Line>(line: string, schema: z.ZodType<Line>) => {
  try {
    return schema.safeParse(JSON.parse(inOurNames(line))).data;
  } catch {
    return undefined;
  }
};

interface FileText {
  name: string;
  text: string;
}
