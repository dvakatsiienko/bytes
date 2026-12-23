import { mkdir, open } from 'node:fs/promises';
import { dirname } from 'node:path';

import { realOf } from '../inside.ts';

/**
 * Adds the lines in one write, which the system never mixes with another
 * process's, and returns once they are on the disk itself. A line a crash cut
 * short gets its line end first, so it spoils nothing but itself. With no
 * lines it only makes the file.
 */
export const appendLines = async (path: string, lines: readonly object[]) => {
  // a link to a folder that is not there yet: the folder is made where it leads
  const end = realOf(path);
  await mkdir(dirname(end), { recursive: true });
  const handle = await open(end, 'a+');
  try {
    const { size } = await handle.stat();
    const last = Buffer.alloc(1);
    if (size > 0) await handle.read(last, 0, 1, size - 1);
    const isCut = size > 0 && last.toString() !== '\n';
    await handle.appendFile(`${ isCut ? '\n' : '' }${ linesOf(lines) }`);
    await handle.sync();
  } finally {
    await handle.close();
  }
};

export const linesOf = (lines: readonly object[]) =>
  lines.map((line) => `${ JSON.stringify(line) }\n`).join('');
