import type { MouseEvent } from 'react';

/** the letter a press means, whatever the layout: with a Ukrainian one, or Caps Lock, the key types another sign */
export const letterOf = ({
  code,
  key,
}: Pick<KeyboardEvent, 'code' | 'key'>) => {
  if (LATIN.test(key)) return key.toLowerCase();

  // on some a letter's key gives a sign with ⇧, and that is what he typed
  if (!/^\p{L}$/u.test(key)) return key;

  return code.startsWith('Key')
    ? code.slice(3).toLowerCase()
    : (SIGNS[ code ] ?? key);
};
/** a sign of ours that is a letter on another layout: «б» and «ю» */
const SIGNS: Record<string, string> = { Comma: ',', Period: '.' };

/** the press is a letter of somebody's words */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/** what he looks at swallows the press, so a line with words would keep the focus and stay unsaved */
export const leaveLine = () => {
  if (document.activeElement instanceof HTMLTextAreaElement)
    document.activeElement.blur();
};

/** a button pressed by mouse gives the focus back, to its row where it stands in one: the next key is for what he looks at, and presses it no second time */
export const dropFocus = ({
  currentTarget,
  detail,
}: MouseEvent<HTMLElement>) => {
  if (detail === 0) return;
  const row = currentTarget.closest<HTMLElement>('[data-row]');
  if (row) row.focus({ preventScroll: true });
  else currentTarget.blur();
};

/** nobody has read what opened by itself this soon after it did */
export const UNREAD_MS = 400;

const LATIN = /^[a-z]$/iu;
