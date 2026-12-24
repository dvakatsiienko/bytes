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
  picked = `${ look } ${ light }`;
  try {
    sessionStorage.setItem(CHANGED, picked);
  } catch {}
  dispatchEvent(new Event(CHANGED));
};

/** a browser that refuses storage keeps the pick until the page goes */
let picked = FIRST;
const read = () => {
  try {
    return sessionStorage.getItem(CHANGED) ?? picked;
  } catch {
    return picked;
  }
};
const listen = (change: () => void) => {
  addEventListener(CHANGED, change);

  return () => removeEventListener(CHANGED, change);
};

export type Light = (typeof lights)[ number ];
export type Look = (typeof looks)[ number ];
