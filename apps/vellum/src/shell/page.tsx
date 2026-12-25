import { useLayoutEffect } from 'react';

import { parseRoute } from '../../wire/index.ts';
import { useSendPresses } from '@/asks';
import { usePath } from '@/nav';
import { CanvasList } from '@/shell/canvas-list';
import { CanvasPage } from '@/shell/canvas-page';
import { Loupe } from '@/shell/loupe';
import { useTheme } from '@/theme/index.ts';

/** the path says what is open: a drawing, the list of them, or a job in the loupe */
export const Page = () => {
  // every page sends what is not saved yet
  useSendPresses();
  const theme = useTheme();
  // kit themes by this class
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [ theme ]);
  const route = parseRoute(usePath());

  switch (route.kind) {
    case 'canvas':
      return (
        <CanvasPage
          key = { route.canvas }
          name = { route.canvas }
          selected = { route.part }
        />
      );
    case 'canvas comments':
      return (
        <CanvasPage
          key = { route.canvas }
          isInComments
          name = { route.canvas }
          openComment = { route.comment }
        />
      );
    case 'canvases':
      return <CanvasList />;
    default:
      return <Loupe target = { route } />;
  }
};
