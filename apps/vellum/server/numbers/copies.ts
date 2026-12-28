import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { DESIGN_FOLDERS } from '../../wire/index.ts';
import { firstThere } from '../first-there.ts';
import { within } from '../inside.ts';
import { givenDesigns, screenCopiesDir } from '../place.ts';

/** outside the design, so the designer's folder and its git hold only the screens */
export const copiesOf = (designDir: string) => {
  const path = realpathSync(designDir);
  const [ now, other ] = DESIGN_FOLDERS.map((folder) =>
    path.replace(OF_FOLDER, `/${ folder }/$<name>`),
  );
  const [ ours, moved ] = [ path, path === now ? other : now ].map((at) =>
    join(screenCopiesDir(), `${ basename(path) }-${ hashOf(at ?? path) }`),
  ) as [string, string];

  // its folder has another name since the last round, and that round still counts
  return inCopies(firstThere([ ours, moved ]));
};

const hashOf = (path: string) =>
  createHash('sha1').update(path).digest('hex').slice(0, 8);
const OF_FOLDER = new RegExp(
  `/(?:${ DESIGN_FOLDERS.join('|') })/(?<name>[^/]+)$`,
  'u',
);

/** a file among the copies, read and written there alone */
export const inCopies = (path: string) => {
  const designs = givenDesigns();
  // beside copied designs they lie in the designs folder, where a link may stand in their way too
  if (designs)
    within(resolve(designs), screenCopiesDir(), 'the designs folder');

  return within(screenCopiesDir(), path, 'the kept screens');
};

export const isScreen = (name: string) =>
  name.endsWith('.dc.html') && !name.startsWith('.');
