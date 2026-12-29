import type { MouseEvent } from 'react';
import { useSyncExternalStore } from 'react';

import { pathInOurs } from '../../wire/index.ts';

/** an old address is the new one before anything looks at it: as the page opens, and when Back leads to one */
const renamePath = () => {
  const path = pathInOurs(location.pathname);
  if (path !== location.pathname)
    history.replaceState(
      history.state,
      '',
      `${ path }${ location.search }${ location.hash }`,
    );
};
renamePath();
window.addEventListener('popstate', renamePath);

/**
 * Moving between the places `wire/links.ts` names is history.pushState, so the
 * page and its screen frames never reload.
 */
export const usePath = () => useSyncExternalStore(subscribe, read);

/** a link to the path already open moves nothing; this tells the surface to frame it again, and the panel to show it */
export const REFRAME_EVENT = 'lens:reframe';

export const navigate = (to: string, state: object | null = null) => {
  const path = pathInOurs(to);
  if (path === location.pathname) {
    window.dispatchEvent(
      new CustomEvent<Reframe>(REFRAME_EVENT, {
        detail: { isInPlace: state === IN_PLACE },
      }),
    );

    return;
  }
  history.pushState(state, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

/** the page is there now, or somewhere in it, and he is not on his way elsewhere */
export const isUnder = (path: string) =>
  `${ location.pathname }/`.startsWith(`${ path }/`);

/** a link that leads on by itself: Back goes to where he came from, not to it */
export const leadOn = (path: string, isSeen = false) => {
  history.replaceState(isSeen ? IN_PLACE : LED, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

/** a tab of the panel: it leads to one thing on a screen, or changes the panel alone and the view stays */
export interface TabLink {
  isPlace: boolean;
  path:    string;
}
export const openTab = ({ isPlace, path }: TabLink) =>
  navigate(path, isPlace ? null : IN_PLACE);

/** a plain click stays in the page; a ⌘-click or a middle click still opens a tab */
export const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>) =>
  follow(event, null);

/** the same for what is pressed on the screens themselves: he sees it already, so the view stays */
export const openInPlace = (event: MouseEvent<HTMLAnchorElement>) =>
  follow(event, IN_PLACE);

/** he opened a link, and was not led here by a press or a key on the page */
export const isByLink = () =>
  !isInPlace() && (history.state as Partial<typeof LED> | null)?.isLed !== true;
const LED = { isLed: true };

/** this page was here before: a reload, or Back from another site. A link he follows inside it is new */
export const isSeenBefore = () => {
  const [ start ] = performance.getEntriesByType(
    'navigation',
  ) as PerformanceNavigationTiming[];

  return start?.type !== 'navigate' && !hasMoved;
};
const firstPath = location.pathname;
let hasMoved = false;
window.addEventListener('popstate', () => {
  hasMoved ||= location.pathname !== firstPath;
});

export const isInPlace = () =>
  (history.state as Partial<typeof IN_PLACE> | null)?.isInPlace === true;
export const IN_PLACE = { isInPlace: true };

/** a click folds what is open there, and the view stays; a double click folds nothing, so its second click brings it back, wherever the list has moved by then */
const fold = (path: string) => {
  foldedAt = location.pathname;
  navigate(path, IN_PLACE);
};
let foldedAt: string | undefined;
window.addEventListener(
  'click',
  ({ detail }) => {
    if (detail < 2) foldedAt = undefined;
  },
  true,
);
window.addEventListener('dblclick', () => {
  if (foldedAt !== undefined) navigate(foldedAt, IN_PLACE);
  foldedAt = undefined;
});

/** the link that is a row's head: it opens the row, or folds the open one */
export const handleHeadClick = (
  event: MouseEvent<HTMLAnchorElement>,
  isFold: boolean,
) => {
  if (!isPlain(event)) return;
  event.preventDefault();
  if (event.detail > 1) return;
  const { pathname } = event.currentTarget;
  if (isFold) fold(pathname);
  else navigate(pathname);
};

/** a closed row opens wherever it is clicked, an open one folds by its head; its words are still his to select, and what is pressed in it keeps its own press */
export const handleRowClick = (
  event: MouseEvent,
  path: string,
  isFold = false,
) => {
  if (
    isPlain(event) &&
    event.detail < 2 &&
    // the hint of a link in it lies over the page
    event.currentTarget.contains(event.target as Node) &&
    !(event.target as Element).closest('a, button, textarea') &&
    getSelection()?.isCollapsed !== false
  )
    (isFold ? fold : navigate)(path);
};

/** with no key held and the main button: the browser keeps the others, a tab of its own with ⌘ */
export const isPlain = (event: MouseEvent) =>
  event.button === 0 &&
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

const follow = (event: MouseEvent<HTMLAnchorElement>, state: object | null) => {
  if (!isPlain(event)) return;
  event.preventDefault();
  navigate(event.currentTarget.pathname, state);
};

export interface Reframe {
  /** pressed on the screens: he sees it already */
  isInPlace: boolean;
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('popstate', onChange);

  return () => window.removeEventListener('popstate', onChange);
};

const read = () => location.pathname;
