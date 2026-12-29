import { useMemo } from 'react';

import { blueprintHome } from '../../wire/index.ts';
import { homeReads } from '@/http';
import { createRemembered } from '@/remembered';

/** Which levels of a drawing he has open, by the drawing's own id: they go along to any name it gets, and another one under its name starts with all of them closed. */
const levels = createRemembered('vellum-open');
const idOf = (blueprint: string) =>
  homeReads.storeId(blueprintHome(blueprint)) ?? blueprint;

export const useOpenLevels = (
  blueprint: string,
  drawing: number,
): readonly string[] => {
  const text = levels.useText(idOf(blueprint));

  return useMemo(() => idsIn(text, drawing), [ drawing, text ]);
};

export const keepOpenLevels = (
  blueprint: string,
  drawing: number,
  ids: Iterable<string>,
) =>
  levels.remember(
    idOf(blueprint),
    JSON.stringify({ drawing, ids: [ ...new Set(ids) ] }),
  );

export const openLevelsNow = (blueprint: string, drawing: number) =>
  idsIn(levels.read(idOf(blueprint)), drawing);

const idsIn = (text: string, drawing: number): readonly string[] => {
  try {
    const kept = JSON.parse(text) as Partial<Kept> | null;

    return kept?.drawing === drawing && Array.isArray(kept.ids)
      ? kept.ids.filter((id) => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
};

interface Kept {
  drawing: number;
  ids:     string[];
}
