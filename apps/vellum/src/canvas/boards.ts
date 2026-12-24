import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';

import type { BoardOnCanvas, Theme } from '../../wire/index.ts';
import { canvasApi } from '../../wire/index.ts';
import { tellInView } from '@/canvas/client.ts';
import type { Parts } from '@/canvas/place.ts';
import type { Rect, Size, View } from '@/geometry';

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const onTheme = (onChange: () => void) => {
  darkQuery.addEventListener('change', onChange);

  return () => darkQuery.removeEventListener('change', onChange);
};
export const useSystemTheme = (): Theme =>
  useSyncExternalStore(onTheme, () => (darkQuery.matches ? 'dark' : 'light'));

/** where the picture of a board is; the other theme's one stands in until there is one */
export const pictureUrl = (
  name: string,
  id: string,
  board: BoardOnCanvas | undefined,
  theme: Theme,
) => {
  const other = theme === 'dark' ? 'light' : 'dark';
  const shown = board?.pictures[ theme ] === undefined ? other : theme;
  const at = board?.pictures[ shown ];

  return at === undefined
    ? undefined
    : `${ canvasApi(name, `boards/${ id }/${ shown }.png`) }?at=${ at }`;
};

/** the boards that are in the window, if only by an edge */
export const idsInView = (
  boards: ReadonlyMap<string, Rect>,
  view: View,
  size: Size,
) =>
  [ ...boards ]
    .filter(([ , { h, w, x, y }]) => {
      const [ left, top ] = [ x * view.scale + view.x, y * view.scale + view.y ];

      return (
        left < size.w &&
        top < size.h &&
        left + w * view.scale > 0 &&
        top + h * view.scale > 0
      );
    })
    .map(([ id ]) => id);

/** tells the server, while he looks, which design boards are in his window */
export const useInView = (
  name: string,
  boards: ReadonlyMap<string, Rect>,
  theme: Theme,
  see: () => { size: Size; view: View | undefined },
) => {
  const tell = useEffectEvent(() => {
    const { size, view } = see();
    if (document.hidden || !view) return;
    const ids = idsInView(boards, view, size);
    // as many as the server takes in one call
    if (ids.length > 0) tellInView(name, ids.slice(0, 200), theme);
  });
  const named = [ ...boards.keys() ].join(' ');
  useEffect(() => {
    if (named === '') return;
    // the drawing has its view once the library is up
    const first = setTimeout(() => tell(), 100);
    const again = setInterval(() => tell(), TELL_MS);

    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [ name, named, theme ]);
};
/** the server forgets it after fifteen seconds */
const TELL_MS = 3000;

/** how large the page of each design board is, by its name */
export const shapesOf = (
  boards: Readonly<Record<string, BoardOnCanvas>> | undefined,
  file: Parts,
) =>
  new Map(
    Object.entries(boards ?? {}).flatMap(([ id, board ]) => {
      const part = file.get(id);

      return part && 'board' in part && 'file' in board
        ? [ [ part.board, [ board.w, board.h ]] as const ]
        : [];
    }),
  );
