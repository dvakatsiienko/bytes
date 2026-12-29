import { useEffect, useState } from 'react';

import type { ScreenOnBlueprint, Theme } from '../../wire/index.ts';

/** the library draws the arrows after it measured the parts, and the letters come last: a picture waits for both */
export const usePictureDrawn = (
  arrows: number | undefined,
  isAsked: boolean,
) => {
  const [ isDrawn, setIsDrawn ] = useState(false);
  useEffect(() => {
    if (!isAsked) return;
    // the picture of a screen may never come
    const late = setTimeout(() => setIsDrawn(true), LONGEST_MS);

    return () => clearTimeout(late);
  }, [ isAsked ]);
  useEffect(() => {
    if (arrows === undefined) return;
    let frame = 0;
    const look = () => {
      if (document.querySelectorAll('.react-flow__edge').length < arrows)
        frame = requestAnimationFrame(look);
      else
        void Promise.all([
          document.fonts.ready,
          ...[ ...document.images ].map((image) =>
            image.decode().catch(() => undefined),
          ),
        ]).then(() => {
          frame = requestAnimationFrame(() => setIsDrawn(true));
        });
    };
    frame = requestAnimationFrame(look);

    return () => cancelAnimationFrame(frame);
  }, [ arrows ]);

  return isDrawn;
};

/** a call of the browser that waits for it ends after 20 s, and began before this page did */
const LONGEST_MS = 15_000;
/** each of these screens that is there has the picture of this theme */
export const isPictured = (
  ids: readonly string[],
  screens: Readonly<Record<string, ScreenOnBlueprint>> | undefined,
  theme: Theme,
) =>
  ids.length === 0 ||
  (screens !== undefined &&
    ids.every((id) => {
      const screen = screens[ id ];

      return !screen || 'why' in screen || screen.pictures[ theme ] !== undefined;
    }));
