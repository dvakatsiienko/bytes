import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { inCopies } from '../numbers/index.ts';
import { screenCopiesDir } from '../place.ts';

/**
 * A screen has no origin, so its own files are given to any page that asks, and
 * another site in this browser is such a page. It can't make up a design's seal.
 * The key lies on the disk: a frame's address is good after a restart too.
 */
export const openSeals = () => {
  let key: string | undefined;

  return (design: string) => {
    key ??= readKey();

    return createHmac('sha256', key).update(design).digest('hex').slice(0, 32);
  };
};

const readKey = () => {
  const file = inCopies(join(screenCopiesDir(), 'screen-key'));
  try {
    const key = readFileSync(file, 'utf8');
    // a death in the middle of the write leaves a part of one
    if (WHOLE.test(key)) return key;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const key = randomBytes(32).toString('hex');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, key, { mode: 0o600 });

  return key;
};
const WHOLE = /^[\da-f]{64}$/u;
