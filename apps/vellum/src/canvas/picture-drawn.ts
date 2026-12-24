import { useEffect, useState } from 'react';

import type { BoardOnCanvas, Theme } from '../../wire/index.ts';

/** the library draws the arrows after it measured the parts, and the letters come last: a picture waits for both */
export const usePictureDrawn = (
  arrows: number | undefined,
  isAsked: boolean,
) => {
  const [ isDrawn, setIsDrawn ] = useState(false);
  useEffect(() => {
    if (!isAsked) return;
    // the picture of a board may never come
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
/** each of these boards that is there has the picture of this theme */
export const isPictured = (
  ids: readonly string[],
  boards: Readonly<Record<string, BoardOnCanvas>> | undefined,
  theme: Theme,
) =>
  ids.length === 0 ||
  (boards !== undefined &&
    ids.every((id) => {
      const board = boards[ id ];

      return !board || 'why' in board || board.pictures[ theme ] !== undefined;
    }));
