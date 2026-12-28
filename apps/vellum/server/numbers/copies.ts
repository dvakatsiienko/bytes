import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { within } from '../inside.ts';
import { screenCopiesDir } from '../place.ts';

/** outside the job, so the designer's folder and its git hold only the screens */
export const copiesOf = (jobDir: string) => {
  const path = realpathSync(jobDir);
  const hash = createHash('sha1').update(path).digest('hex').slice(0, 8);

  return inCopies(join(screenCopiesDir(), `${ basename(path) }-${ hash }`));
};

/** a file among the copies, read and written there alone */
export const inCopies = (path: string) => {
  const jobs = process.env.VELLUM_JOBS;
  // beside copied jobs they lie in the jobs folder, where a link may stand in their way too
  if (jobs) within(resolve(jobs), screenCopiesDir(), 'the jobs folder');

  return within(screenCopiesDir(), path, 'the kept screens');
};

export const isScreen = (name: string) =>
  name.endsWith('.dc.html') && !name.startsWith('.');
