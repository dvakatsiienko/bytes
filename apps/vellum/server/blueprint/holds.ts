import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';

import type { Change } from '../../layout/index.ts';
import { isPlaced, partId } from '../../wire/index.ts';
import type { Blueprint, HoldBody } from '../../wire/index.ts';

/**
 * What dima has in his hand on one blueprint, by the signs his pages give. Until he lets go no agent changes that part or a
 * section around it. It is on disk, so a server that starts anew in the middle of a drag knows it at once.
 */
export const createHolds = (
  file: string,
  now: () => number = Date.now,
  /** throws once the drawing went from here: another one may have its name and its folder */
  mustStand: () => void = () => {},
) => {
  // his page could sign to no server while there was none, so each has its time again; one from long ago has not
  let holds: readonly Hold[] = readHolds(file)
    .filter(({ at }) => Math.abs(now() - at) < AWAY_MS)
    .map((one) => ({ ...one, at: now() }));
  /** when each ended: a sign can come later than the edit that ended its hold */
  const over = new Map<string, number>();
  // a clock that was set back keeps none for longer
  const inForce = () =>
    holds.filter(({ at }) => Math.abs(now() - at) < LASTS_MS);
  const keep = (next: readonly Hold[]) => {
    holds = next;
    write();
    clearWhenOver();
  };
  /** a drawing's folder that is gone stays gone */
  const write = () => {
    try {
      mustStand();
      writeFileSync(file, JSON.stringify(holds));
    } catch {
      // no room, or the folder is gone: the next server knows it by its age
    }
  };
  let late: NodeJS.Timeout | undefined;
  /** one that no sign goes on with leaves the disk too, or the next server would give it its time again */
  const clearWhenOver = () => {
    clearTimeout(late);
    if (holds.length === 0) return;
    late = setTimeout(() => {
      holds = inForce();
      write();
      clearWhenOver();
    }, LASTS_MS);
    late.unref();
  };
  clearWhenOver();
  const end = (key: string) => {
    for (const [ one, at ] of over) if (now() - at > LATE_MS) over.delete(one);
    over.set(key, now());
    if (holds.some((one) => one.key === key))
      keep(inForce().filter((one) => one.key !== key));
  };

  return {
    /** a part he has in his hand on any page */
    any:  (): string | undefined => inForce()[ 0 ]?.part,
    end,
    /** its edit can't be written this moment, so it is his still */
    goOn: (key: string) => {
      if (holds.some((one) => one.key === key))
        keep(
          holds.map((one) => (one.key === key ? { ...one, at: now() } : one)),
        );
    },
    /** false when another page of his has that part */
    sign: ({ isOver, key, page, part }: HoldBody): boolean => {
      if (isOver) end(key);
      if (isOver || over.has(key)) return true;
      // one he let go of before may wait for its edit still, and ends with it
      const others = inForce().filter(
        (one) => one.key !== key && !(one.page === page && one.part === part),
      );
      if (others.some((one) => one.part === part)) return false;
      mustStand();
      mkdirSync(dirname(file), { recursive: true });
      keep([ ...others, { at: now(), key, page, part }]);

      return true;
    },
    /** the part in his hand that these changes are about, or that sits in one of them */
    touchedBy: (
      blueprint: Blueprint,
      changes: readonly Pick<Change, 'id'>[],
    ): string | undefined => {
      const ids = new Set(changes.map(({ id }) => id));

      return inForce().find(({ part }) => {
        for (let at: string | undefined = part; at !== undefined;) {
          if (ids.has(at)) return true;
          const one = blueprint.get(at);
          at = isPlaced(one) ? one.in : undefined;
        }

        return false;
      })?.part;
    },
  };
};

/** three signs may be lost before a page that went away lets go */
const LASTS_MS = 15_000;
/** a server that starts anew in the middle of a drag is back sooner. Later, a part he still holds is his again with his page's next sign, and one he let go of meanwhile waits for its edit unheld */
const AWAY_MS = 600_000;
/** no sign is so long on its way */
const LATE_MS = 600_000;

const holdLines = z.array(
  z.object({
    at:   z.number(),
    key:  z.string(),
    page: z.string(),
    part: partId,
  }),
);
type Hold = z.infer<typeof holdLines>[ number ];

/** a file cut off by a death holds nothing: his page signs again within seconds */
const readHolds = (file: string): readonly Hold[] => {
  try {
    return holdLines.parse(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return [];
  }
};
