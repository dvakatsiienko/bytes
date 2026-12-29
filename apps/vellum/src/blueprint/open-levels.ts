import { useMemo } from 'react';

import { createRemembered } from '@/remembered';

/** Which levels of a drawing he has open. Another drawing under the same name starts with all of them closed. */
const levels = createRemembered('vellum-open');

export const useOpenLevels = (
  blueprint: string,
  drawing: number,
): readonly string[] => {
  const text = levels.useText(blueprint);

  return useMemo(() => idsIn(text, drawing), [ drawing, text ]);
};

export const keepOpenLevels = (
  blueprint: string,
  drawing: number,
  ids: Iterable<string>,
) =>
  levels.remember(
    blueprint,
    JSON.stringify({ drawing, ids: [ ...new Set(ids) ] }),
  );

/** the same drawing under a new name */
export const moveOpenLevels = (from: string, to: string) => {
  levels.remember(to, levels.read(from));
  levels.remember(from, '');
};

export const openLevelsNow = (blueprint: string, drawing: number) =>
  idsIn(levels.read(blueprint), drawing);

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
