import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';

/**
 * Hears each change the server tells of on one of its streams, and says whether
 * this tab is in the background: the browser holds six connections to one
 * address for all its tabs together, so such a tab gives its own back and has
 * to ask by itself.
 */
export const useFollow = (
  path: string | undefined,
  onChange: () => unknown,
) => {
  const isHidden = useSyncExternalStore(onVisibility, () => document.hidden);
  const tell = useEffectEvent(onChange);
  useEffect(() => {
    if (path === undefined || isHidden) return;
    let events: EventSource;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const follow = () => {
      events = new EventSource(path);
      // the first line comes on every connect: a change made before it was never heard
      events.addEventListener('message', () => tell());
      // the browser connects again after a cut, but gives up on an answer that is no stream
      events.addEventListener('error', () => {
        // the server went away: asked at once, so the page says so
        tell();
        if (events.readyState === EventSource.CLOSED)
          timer = setTimeout(follow, REOPEN_MS);
      });
    };
    follow();

    return () => {
      clearTimeout(timer);
      events.close();
    };
  }, [ path, isHidden ]);

  return isHidden;
};

const onVisibility = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);

  return () => document.removeEventListener('visibilitychange', onChange);
};

/** a tab in the background asks this often */
export const HIDDEN_MS = 15_000;
/** how soon a channel the server refused is asked for again */
const REOPEN_MS = 2000;
