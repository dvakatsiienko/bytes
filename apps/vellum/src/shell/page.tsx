import { useLayoutEffect } from 'react';

import { parseRoute } from '../../wire/index.ts';
import { usePath } from '@/nav';
import { BlueprintList } from '@/shell/blueprint-list';
import { BlueprintPage } from '@/shell/blueprint-page';
import { Lens } from '@/shell/lens';
import { useTheme } from '@/theme/index.ts';

/** the path says what is open: a drawing, the list of them, or a design in the lens */
export const Page = () => {
  const theme = useTheme();
  // kit themes by this class
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [ theme ]);
  const route = parseRoute(usePath());

  switch (route.kind) {
    case 'blueprint':
      return (
        <BlueprintPage
          key = { route.blueprint }
          name = { route.blueprint }
          selected = { route.part }
        />
      );
    case 'blueprint comments':
      return (
        <BlueprintPage
          key = { route.blueprint }
          isInComments
          name = { route.blueprint }
          openComment = { route.comment }
        />
      );
    case 'blueprints':
      return <BlueprintList />;
    default:
      return <Lens target = { route } />;
  }
};
