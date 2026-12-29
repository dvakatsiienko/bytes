import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { highestOf } from '../../layout/index.ts';
import type { Highest } from '../../layout/index.ts';
import {
  DRAWING_ENDINGS,
  inOurNames,
  jsonOf,
  letterOf,
} from '../../wire/index.ts';
import type { Blueprint, BlueprintPart, Kind } from '../../wire/index.ts';
import { firstThere } from '../first-there.ts';
import { writeWhole } from '../write-whole.ts';
import { readBlueprint } from './blueprint-file.ts';

/**
 * The drawings git or a hand took the place of. `last` is what the file held
 * when it was last read or written here; once it holds something else, `last`
 * goes to the kept ones first, twenty of them, no text twice. The numbers of all
 * parts ever seen stay, or a comment on a part that is gone would sit on a new one.
 */
export const createVersions = (dir: string) => {
  const lastPath = () => fileOf(dir, 'last');
  const keptDir = join(dir, 'kept');
  /** an id a line, the highest of its kind */
  const numbersPath = join(dir, 'highest-ids');
  const pathOf = (number: number) => fileOf(keptDir, String(number));

  const last = () => textAt(lastPath());
  /** the highest number of each kind that was ever in the file */
  const highest = async (...texts: (string | undefined)[]) =>
    [ await last(), ...texts ].reduce(
      (before: Highest, text) => highestOf(idsIn(text), before),
      highestOf((await textAt(numbersPath))?.split('\n').filter(Boolean) ?? []),
    );
  const numbers = async () =>
    (await readdir(keptDir).catch(() => []))
      .flatMap((name) => {
        const ending = DRAWING_ENDINGS.find((one) => name.endsWith(one));
        const number = /^\d+$/u.exec(
          name.slice(0, -(ending ?? '').length),
        )?.[ 0 ];

        return number === undefined ? [] : [ Number(number) ];
      })
      .toSorted((a, b) => b - a);

  const keep = async (text: string) => {
    const before = await numbers();
    await mkdir(keptDir, { recursive: true });
    await writeWhole(pathOf((before[ 0 ] ?? 0) + 1), text);
    const texts = await Promise.all(
      before.map(async (number) => ({
        number,
        text: await textAt(pathOf(number)),
      })),
    );
    // the same drawing again, as a branch that comes and goes brings it, takes no second place
    const others = texts.filter((one) => one.text !== text);
    const gone = [
      ...texts.filter((one) => one.text === text),
      ...others.slice(KEPT - 1),
    ];
    await Promise.all(gone.map(({ number }) => rm(pathOf(number))));
  };

  return {
    highest,
    keep,
    last,
    /** newest first; `now` is what the file holds, which needs no giving back */
    list: async (now: string | undefined): Promise<Version[]> => {
      const kept = await Promise.all(
        (await numbers()).map(async (number) => ({
          name: String(number),
          path: pathOf(number),
        })),
      );
      const all = await Promise.all(
        [{ name: 'last', path: lastPath() }, ...kept ].map(
          async ({ name, path }) => {
            const text = await textAt(path);
            if (text === undefined || text === now) return [];
            const read = readBlueprint(text);

            return [
              {
                at:    (await stat(path)).mtime.toISOString(),
                name,
                parts: read.is === 'good' ? read.blueprint.size : undefined,
                text,
              },
            ];
          },
        ),
      );

      return all.flat();
    },
    /** these drawings, read once, whatever is asked of them */
    replaced: () => {
      const texts = numbers().then((all) =>
        Promise.all(
          all.map(async (number) => {
            const text = inOurNames((await textAt(pathOf(number))) ?? '');
            let blueprint: Blueprint | undefined;

            return {
              part: (id: string) => {
                if (!blueprint) {
                  const read = readBlueprint(text);
                  blueprint = read.is === 'good' ? read.blueprint : new Map();
                }

                return blueprint.get(id);
              },
              text,
            };
          }),
        ),
      );

      return {
        /** the part as the newest of them has it */
        newest: async (id: string) => {
          for (const { part } of await texts) {
            const found = part(id);
            if (found) return found;
          }

          return undefined;
        },
        /** the part in each where it stands otherwise than `now` */
        partsOtherThan: async (id: string, now: BlueprintPart) => {
          const line = `${ JSON.stringify(id) }: ${ jsonOf(id, now) },`;

          return (await texts).flatMap(({ part, text }) => {
            // most are the same, and to look for a line is quicker than to read them all
            const other = text.includes(line) ? undefined : part(id);

            return other ? [ other ] : [];
          });
        },
      };
    },
    /** a part as the newest of all these drawings has it, and until when it was there; of the ones put away since then, when that is said. Each drawing is read once, whatever is asked of them */
    partsOnce: () => {
      const reads = numbers().then((all) =>
        [ lastPath(), ...all.map(pathOf) ].map((path) => {
          const time = timeOf(path);
          let read: Promise<Blueprint> | undefined;

          return {
            blueprint: () => {
              read ??= textAt(path).then((text = '') => {
                const one = readBlueprint(text);

                return one.is === 'good' ? one.blueprint : new Map();
              });

              return read;
            },
            time,
          };
        }),
      );

      return async (id: string, since = 0) => {
        for (const { blueprint, time } of await reads) {
          const until = Math.floor(await time);
          // the edit's time has no part of a millisecond, and the drawing it was made on may be put away in the same one
          if (since > 0 && until <= since) return undefined;
          const whole = await blueprint();
          const part = whole.get(id);
          if (part) return { part, until, whole };
        }

        return undefined;
      };
    },
    /** what the file holds now, by our own edit or by somebody else's hand */
    see: async (text: string, by: 'other' | 'us') => {
      const before = await last();
      if (before === text) return;
      const isOther =
        before !== undefined && inOurNames(before) !== inOurNames(text);
      if (isOther && by === 'other') await keep(before);
      await mkdir(dir, { recursive: true });
      await writeWhole(numbersPath, idsOf(await highest(text)).join('\n'));
      await writeWhole(lastPath(), text);
    },
  };
};

const idsOf = (highest: Highest) =>
  Object.entries(highest).map(
    ([ kind, number ]) => `${ letterOf(kind as Kind) }${ number }`,
  );
const idsIn = (text = '') => {
  const read = readBlueprint(text);

  return read.is === 'good' ? read.blueprint.keys() : [];
};

const fileOf = (dir: string, name: string) => {
  const [ now, other ] = DRAWING_ENDINGS;

  return firstThere([ join(dir, name + now), join(dir, name + other) ]);
};

const textAt = (path: string) =>
  readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });

/** 0 when it is not there */
const timeOf = (path: string) =>
  stat(path).then(
    ({ mtimeMs }) => mtimeMs,
    () => 0,
  );

const KEPT = 20;

export interface Version {
  at:    string;
  /** what gives it back: `last`, or its number */
  name:  string;
  /** none in one that was broken when it was put away */
  parts: number | undefined;
  text:  string;
}
