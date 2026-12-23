import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

import { BrokenFileError, InputError } from '../errors.ts';

export const readJson = async (path: string, fallback: unknown) => {
  if (!existsSync(path)) {
    if (fallback !== undefined) return fallback;
    throw new InputError(`no ${ basename(path) } at ${ path }`);
  }

  const text = await readFile(path, 'utf8');
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new BrokenFileError(
      `${ basename(path) } is not valid json: ${ error instanceof Error ? error.message : String(error) }`,
      { cause: error },
    );
  }
};

/** write then rename: a reader never sees half a file */
export const writeJson = async (path: string, value: unknown) => {
  const temp = `${ path }.${ randomUUID() }.tmp`;
  await writeFile(temp, `${ JSON.stringify(value, null, 2) }\n`);
  await rename(temp, path);
};
