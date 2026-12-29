import { existsSync } from 'node:fs';

/** of the names one thing has on disk, the one it stands under; the first while it stands nowhere */
export const firstThere = ([ first, ...others ]: readonly [
  string,
  ...string[],
]) =>
  existsSync(first)
    ? first
    : (others.find((path) => existsSync(path)) ?? first);
