'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';

/** one key presses the control that names it in `aria-keyshortcuts`, so a key never does more than a click. `?` lists them */
export const Hotkeys = () => {
  const listRef = useRef<HTMLDialogElement>(null);
  const isOn = useIsHotkeysOn();

  useEffect(() => {
    document.documentElement.toggleAttribute('data-hotkeys-off', !isOn);
    if (!isOn) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey)
        return;
      // on some systems the right alt sets no `altKey`
      if (event.getModifierState('AltGraph')) return;
      if (event.target instanceof Element && event.target.closest(TYPING))
        return;
      const list = listRef.current;

      // by the sign or by its place: another layout keeps «?» elsewhere
      if (event.key === '?' || (event.shiftKey && event.code === 'Slash')) {
        if (list?.open) list.close();
        else list?.showModal();

        return;
      }
      if (event.shiftKey || list?.open) return;
      const control = findControl(keyNames[ event.code ]);
      if (!control || control.ariaCurrent === 'page') return;
      control.dataset.down = '';
      control.click();
    };
    const release = () => {
      for (const control of document.querySelectorAll<HTMLElement>(
        '[data-down]',
      ))
        delete control.dataset.down;
    };
    const listeners = new AbortController();
    const { signal } = listeners;
    addEventListener('keydown', handleKeyDown, { signal });
    addEventListener('keyup', release, { signal });
    addEventListener('blur', release, { signal });

    return () => {
      release();
      listeners.abort();
    };
  }, [ isOn ]);

  // the browser's back changes the page under an open list
  useEffect(() => {
    const close = () => listRef.current?.close();
    addEventListener('popstate', close);

    return () => removeEventListener('popstate', close);
  }, []);

  const rowListJSX = rows.map((row) => {
    return (
      <div key = { row.does } className = 'contents'>
        <dt className = 'flex gap-[6px]'>
          { row.caps.map((cap) => {
            return (
              <kbd key = { cap } className = 'part-cap column:grid'>
                { cap }
              </kbd>
            );
          }) }
        </dt>
        <dd>{ row.does }</dd>
      </div>
    );
  });

  return (
    <>
      { /* seen only when the keyboard reaches it: the bar is drawn without it */ }
      <button
        aria-haspopup = 'dialog'
        aria-keyshortcuts = '?'
        className = 'part-key h-[36px] not-focus-visible:sr-only noscript:hidden column:absolute column:top-full column:right-[var(--pad)]'
        type = 'button'
        onClick = { () => listRef.current?.showModal() }>
        Hotkeys
      </button>
      <dialog
        ref = { listRef }
        aria-labelledby = 'hotkeys'
        className = 'part-list'
        closedby = 'any'>
        <div className = 'p-[28px]'>
          <h2 className = 'text-[15px] leading-none font-semibold' id = 'hotkeys'>
            Hotkeys
          </h2>
          <dl className = 'mt-[20px] grid grid-cols-[auto_1fr] items-center gap-x-[14px] gap-y-[12px] text-[15px] leading-[1.3]'>
            { rowListJSX }
          </dl>
          <div className = 'part-cut mx-0! my-[20px]' />
          <div className = 'flex items-center justify-between gap-[24px] text-[15px] leading-none font-semibold'>
            <span id = 'hotkeys-on'>Listen to these keys</span>
            <button
              aria-checked = { isOn }
              aria-labelledby = 'hotkeys-on'
              className = 'part-switch'
              role = 'switch'
              type = 'button'
              onClick = { () => writeIsOn(!isOn) }>
              <span aria-hidden className = 'part-knob' />
            </button>
          </div>
          <form className = 'mt-[24px] flex' method = 'dialog'>
            <button className = 'part-key'>Close</button>
          </form>
        </div>
      </dialog>
    </>
  );
};

export const useIsHotkeysOn = () => {
  return useSyncExternalStore(listen, readIsOn, () => true);
};

/** a visited page stays in the document hidden, with the same keys on it */
const findControl = (name: string | undefined) => {
  if (!name) return;

  return [
    ...document.querySelectorAll<HTMLElement>(`[aria-keyshortcuts='${ name }']`),
  ].find((control) => control.parentElement?.checkVisibility());
};

/** by the key's place, so they work on a Ukrainian layout too */
const keyNames: Record<string, string> = {
  ArrowLeft:  'ArrowLeft',
  ArrowRight: 'ArrowRight',
  Digit1:     '1',
  Digit2:     '2',
  KeyE:       'E',
  KeyG:       'G',
  KeyT:       'T',
};
const rows = [
  { caps: [ '1' ], does: 'The cover' },
  { caps: [ '2' ], does: 'The CV' },
  { caps: [ '←', '→' ], does: 'Another app, on the cover' },
  { caps: [ 'T' ], does: 'Light or dark' },
  { caps: [ 'G' ], does: 'Get the PDF' },
  { caps: [ 'E' ], does: 'Copy the email address' },
  { caps: [ '?' ], does: 'This list' },
];
const TYPING = 'input, textarea, select, [contenteditable]';

const STORE = 'hotkeys';
/** a browser that refuses storage still keeps the choice until the page goes */
let choice: string | null = null;
const readIsOn = () => {
  try {
    choice = localStorage.getItem(STORE) ?? choice;
  } catch {}

  return choice !== 'off';
};
const writeIsOn = (isOn: boolean) => {
  choice = isOn ? 'on' : 'off';
  try {
    localStorage.setItem(STORE, choice);
  } catch {}
  // `storage` reaches the other tabs only
  dispatchEvent(new Event(STORE));
};
const listen = (change: () => void) => {
  addEventListener('storage', change);
  addEventListener(STORE, change);

  return () => {
    removeEventListener('storage', change);
    removeEventListener(STORE, change);
  };
};
