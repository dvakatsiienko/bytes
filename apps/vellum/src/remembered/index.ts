import { useSyncExternalStore } from 'react';

/** one text a name, for how he left a list or a drawing: in this browser alone, shared by his tabs, and no agent sees it */
export const createRemembered = (prefix: string) => {
  const unkept = new Map<string, string>();
  const listeners = new Set<() => void>();
  const keyOf = (name: string) => `${ prefix }:${ name }`;
  const read = (name: string) => {
    try {
      return unkept.get(name) ?? localStorage.getItem(keyOf(name)) ?? '';
    } catch {
      // blocked, not only full: it throws at a look too
      return '';
    }
  };
  const onChange = (tell: () => void) => {
    listeners.add(tell);
    window.addEventListener('storage', tell);

    return () => {
      listeners.delete(tell);
      window.removeEventListener('storage', tell);
    };
  };

  return {
    read,
    remember: (name: string, text: string) => {
      try {
        localStorage.setItem(keyOf(name), text);
        unkept.delete(name);
      } catch {
        // the browser is full: this tab knows it until it is closed
        unkept.set(name, text);
      }

      for (const tell of listeners) tell();
    },
    // named as a hook, or the compiler skips the call
    useText: (name: string) => useSyncExternalStore(onChange, () => read(name)),
  };
};
