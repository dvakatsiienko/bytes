import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { within } from '../inside.ts';
import { screenCopiesDir } from '../place.ts';

/** outside the design, so the designer's folder and its git hold only the screens */
export const copiesOf = (designDir: string) => {
  const path = realpathSync(designDir);
  const hash = createHash('sha1').update(path).digest('hex').slice(0, 8);

  return inCopies(join(screenCopiesDir(), `${ basename(path) }-${ hash }`));
};

/** a file among the copies, read and written there alone */
export const inCopies = (path: string) => {
  const designs = process.env.VELLUM_DESIGNS;
  // beside copied designs they lie in the designs folder, where a link may stand in their way too
  if (designs)
    within(resolve(designs), screenCopiesDir(), 'the designs folder');

  return within(screenCopiesDir(), path, 'the kept screens');
};

export const isScreen = (name: string) =>
  name.endsWith('.dc.html') && !name.startsWith('.');
