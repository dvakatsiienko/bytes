import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { basename, dirname, join } from 'node:path';

import { InputError } from '../errors.ts';
import { isInside } from '../inside.ts';
import { designFoldersOf } from '../place.ts';
import { decisionsFilesOf } from '../store/index.ts';
import { openStream, SETTLE_MS, tellAll, whoListens } from './stream.ts';
import { watchDesign } from './watch-design.ts';

/**
 * The designs under one folder. A request names a design, so the name is held to what
 * the folder lists, and a link that leads out of the folder is no design.
 */
export const openDesigns = (root: string) => {
  const started = Date.now();
  /** a design is watched from the first request that names it, until the server stops */
  const open = new Map<string, OpenDesign>();
  const dirs = async () =>
    (
      await Promise.all(
        designFoldersOf(root).map(async (folder) =>
          (await readdir(folder))
            .map((name) => join(folder, name))
            .filter(
              (dir) =>
                decisionsFilesOf(dir).length > 0 && isInside(folder, dir),
            ),
        ),
      )
    ).flat();
  const names = async () =>
    [ ...new Set((await dirs()).map((dir) => basename(dir))) ].toSorted();
  /** where it lies, with nothing opened, watched or put right in it */
  const dirOf = async (name: string) => {
    const [ dir, other ] = (await dirs()).filter((one) => basename(one) === name);
    if (other)
      throw new InputError(
        `${ name } stands in two folders, ${ dir } and ${ other }: move one of them away`,
      );

    return dir;
  };
  const find = async (name: string) => {
    const known = open.get(name);
    if (
      known &&
      existsSync(known.dir) &&
      isInside(dirname(known.dir), known.dir)
    )
      return known;
    if (known) drop(known);
    open.delete(name);
    const dir = await dirOf(name);
    if (dir === undefined) return undefined;
    // another request opened it while the folder was read
    const raced = open.get(name);
    if (raced) return raced;
    const listeners = new Set<ServerResponse>();
    const waits = new Set<ServerResponse>();
    const tell = () => tellAll(listeners);
    const stop = watchDesign(dir, tell);
    const design: OpenDesign = {
      dir,
      listeners,
      listens: () => whoListens(waits.size > 0, started),
      stop,
      tell,
      waits,
    };
    // a page that asked too early hears who listens after all
    setTimeout(tell, Math.max(0, started + SETTLE_MS - Date.now())).unref();
    open.set(name, design);

    return design;
  };

  return {
    dirOf,
    find,
    names,
    stop: () => {
      for (const design of open.values()) drop(design);
      open.clear();
    },
  };
};

/** its pages are let go too, so they ask again and find the design that took its place */
const drop = (design: OpenDesign) => {
  design.stop();

  for (const listener of design.listeners) listener.end();
};

/** a page or a `wait` hears each change of the design */
export const streamChanges = (
  design: OpenDesign,
  res: ServerResponse,
  isWait: boolean,
) => {
  openStream(design.listeners, res);
  if (!isWait) return;
  design.waits.add(res);
  design.tell();
  res.on('close', () => {
    design.waits.delete(res);
    design.tell();
  });
};

export interface OpenDesign {
  dir:       string;
  listeners: Set<ServerResponse>;
  /** whether a `wait` runs for the designer */
  listens:   () => 'no' | 'unknown' | 'yes';
  stop:      () => void;
  /** every page and every `wait` that follows it reads it again */
  tell:      () => void;
  /** the ones of the listeners that are a `wait` */
  waits:     Set<ServerResponse>;
}
