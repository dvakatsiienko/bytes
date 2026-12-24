import { useSyncExternalStore } from 'react';

/** three ways to draw the record and two ways for its light, side by side on a preview until dima picks */
export const looks = [ 'solid', 'set', 'still' ] as const;
export const lights = [ 'sweep', 'follow' ] as const;

const CHANGED = 'record-try';
const FIRST = 'solid sweep';

export const useTry = () => {
  const [ look, light ] = useSyncExternalStore(listen, read, () => FIRST).split(
    ' ',
  );

  return {
    light: lights.find((one) => one === light) ?? 'sweep',
    look:  looks.find((one) => one === look) ?? 'solid',
  };
};

export const pickTry = (look: Look, light: Light) => {
  sessionStorage.setItem(CHANGED, `${ look } ${ light }`);
  dispatchEvent(new Event(CHANGED));
};

const read = () => sessionStorage.getItem(CHANGED) ?? FIRST;
const listen = (change: () => void) => {
  addEventListener(CHANGED, change);

  return () => removeEventListener(CHANGED, change);
};

export type Light = (typeof lights)[ number ];
export type Look = (typeof looks)[ number ];
