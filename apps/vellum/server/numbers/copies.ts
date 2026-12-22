import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { basename, join } from 'node:path';

import { boardCopiesDir } from '../place.ts';

/** outside the job, so the designer's folder and its git hold only the boards */
export const copiesOf = (jobDir: string) => {
  const path = realpathSync(jobDir);
  const hash = createHash('sha1').update(path).digest('hex').slice(0, 8);

  return join(boardCopiesDir(), `${ basename(path) }-${ hash }`);
};

export const isBoard = (name: string) =>
  name.endsWith('.dc.html') && !name.startsWith('.');
