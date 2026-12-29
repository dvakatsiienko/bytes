import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

import { BrokenFileError, InputError } from '../errors.ts';

export const readJson = async (
  path: string,
  fallback: unknown,
  /** what its text goes through first */
  turn = (text: string) => text,
) => {
  if (!existsSync(path)) {
    if (fallback !== undefined) return fallback;
    throw new InputError(`no ${ basename(path) } at ${ path }`);
  }

  return parseJson(path, turn(await readFile(path, 'utf8')));
};

export const parseJson = (path: string, text: string) => {
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new BrokenFileError(
      `${ basename(path) } is not valid json: ${ error instanceof Error ? error.message : String(error) }`,
      { cause: error },
    );
  }
};
