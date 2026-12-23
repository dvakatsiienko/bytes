import { useMemo, useSyncExternalStore } from 'react';

/**
 * Which levels of a drawing he has open: in this browser alone, shared by his tabs, and no agent sees it. Another
 * drawing under the same name starts with all of them closed.
 */
export const useOpenLevels = (
  canvas: string,
  drawing: number,
): readonly string[] => {
  const text = useSyncExternalStore(onChange, () => read(canvas));

  return useMemo(() => idsIn(text, drawing), [ drawing, text ]);
};

export const keepOpenLevels = (
  canvas: string,
  drawing: number,
  ids: Iterable<string>,
) => {
  const text = JSON.stringify({ drawing, ids: [ ...new Set(ids) ] });
  try {
    localStorage.setItem(keyOf(canvas), text);
    unkept.delete(canvas);
  } catch {
    // the browser is full: this tab knows it until it is closed
    unkept.set(canvas, text);
  }

  for (const tell of listeners) tell();
};

export const openLevelsNow = (canvas: string, drawing: number) =>
  idsIn(read(canvas), drawing);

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

const keyOf = (canvas: string) => `vellum-open:${ canvas }`;
const read = (canvas: string) =>
  unkept.get(canvas) ?? localStorage.getItem(keyOf(canvas)) ?? '';
const unkept = new Map<string, string>();
const listeners = new Set<() => void>();
const onChange = (tell: () => void) => {
  listeners.add(tell);
  window.addEventListener('storage', tell);

  return () => {
    listeners.delete(tell);
    window.removeEventListener('storage', tell);
  };
};

interface Kept {
  drawing: number;
  ids:     string[];
}
