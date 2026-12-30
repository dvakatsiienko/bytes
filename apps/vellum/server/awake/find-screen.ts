import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { ScreenOnBlueprint } from '../../wire/index.ts';
import { isInside, realOf } from '../inside.ts';
import {
  askAgain,
  readDecisions,
  readScreenList,
  screensDirOf,
} from '../store/index.ts';

/**
 * Which screen of a design a part of a blueprint means, `<design>/<file>`, or why there is
 * none. The words come with a branch, so they name a design and a screen of its
 * list and are never a path. Looking writes nothing: not in the design either.
 */
export const findScreen = async (
  dirOf: DesignDir,
  says: string,
): Promise<FoundScreen | { why: string }> => {
  const [ design = '', file = '', ...rest ] = says.split('/');
  if (design === '' || file === '' || rest.length > 0)
    return { why: `${ says } names no screen: it is <design>/<file>` };
  try {
    const designDir = await dirOf(design);
    if (designDir === undefined)
      return { why: `there is no design ${ design } here` };
    const dir = screensDirOf(designDir, await readDecisions(designDir));
    // the design's own folder holds what he said in it, and a screen can read all of the folder it lies in
    if (dirname(realOf(dir)) === realOf(dirname(designDir)))
      return { why: `${ design } has no folder of its own for its screens` };
    const { boards: screens } = await readScreenList(designDir, dir);
    const box = Object.hasOwn(screens, file) ? screens[ file ] : undefined;
    const path = join(dir, file);
    const isThere =
      box && (await askAgain(async () => existsSync(path) || undefined));
    if (!isThere) return { why: `${ design } has no screen ${ file }` };
    if (!isInside(dir, path))
      return { why: `${ file } of ${ design } is a link out of its folder` };

    return { dir, file, h: box.h, design, title: box.title ?? file, w: box.w };
  } catch (error) {
    // what is wrong with a design is that design's to say, and the drawing goes on
    return {
      why: `${ design } can't be read now: ${ error instanceof Error ? error.message : String(error) }`,
    };
  }
};

/** where a design lies, if the server has it */
type DesignDir = (design: string) => Promise<string | undefined>;

export type FoundScreen = Omit<
  Extract<ScreenOnBlueprint, { file: string }>,
  'pictures'
> & {
  /** the folder it lies in: all its files, and nothing beside them, are its own */
  dir: string;
};
