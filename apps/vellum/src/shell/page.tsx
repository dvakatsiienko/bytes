import { parseRoute } from '../../wire/index.ts';
import { useSendPresses } from '@/asks';
import { usePath } from '@/nav';
import { CanvasList } from '@/shell/canvas-list';
import { CanvasPage } from '@/shell/canvas-page';
import { Loupe } from '@/shell/loupe';

/** the path says what is open: a drawing, the list of them, or a job in the loupe */
export const Page = () => {
  // every page sends what is not saved yet
  useSendPresses();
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
