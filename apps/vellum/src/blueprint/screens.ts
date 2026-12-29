import { useEffect, useEffectEvent } from 'react';

import type { ScreenOnBlueprint, Theme } from '../../wire/index.ts';
import { blueprintApi } from '../../wire/index.ts';
import { tellInView } from '@/blueprint/client.ts';
import type { Parts } from '@/blueprint/place.ts';
import type { Rect, Size, View } from '@/geometry';

/** where the picture of a screen is; the other theme's one stands in until there is one */
export const pictureUrl = (
  name: string,
  id: string,
  screen: ScreenOnBlueprint | undefined,
  theme: Theme,
) => {
  const other = theme === 'dark' ? 'light' : 'dark';
  const shown = screen?.pictures[ theme ] === undefined ? other : theme;
  const at = screen?.pictures[ shown ];

  return at === undefined
    ? undefined
    : `${ blueprintApi(name, `screens/${ id }/${ shown }.png`) }?at=${ at }`;
};

/** the screens that are in the window, if only by an edge */
export const idsInView = (
  screens: ReadonlyMap<string, Rect>,
  view: View,
  size: Size,
) =>
  [ ...screens ]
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

/** tells the server, while he looks, which screens of designs are in his window */
export const useInView = (
  name: string,
  screens: ReadonlyMap<string, Rect>,
  theme: Theme,
  see: () => { size: Size; view: View | undefined },
) => {
  const tell = useEffectEvent(() => {
    const { size, view } = see();
    if (document.hidden || !view) return;
    const ids = idsInView(screens, view, size);
    // as many as the server takes in one call
    if (ids.length > 0) tellInView(name, ids.slice(0, 200), theme);
  });
  const named = [ ...screens.keys() ].join(' ');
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

/** how large the page of each design's screen is, by its name */
export const shapesOf = (
  screens: Readonly<Record<string, ScreenOnBlueprint>> | undefined,
  file: Parts,
) =>
  new Map(
    Object.entries(screens ?? {}).flatMap(([ id, screen ]) => {
      const part = file.get(id);

      return part && 'screen' in part && 'file' in screen
        ? [ [ part.screen, [ screen.w, screen.h ]] as const ]
        : [];
    }),
  );
