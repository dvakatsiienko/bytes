/** the letter a press means, whatever the layout: with a Ukrainian one, or Caps Lock, the key types another sign */
export const letterOf = ({
  code,
  key,
}: Pick<KeyboardEvent, 'code' | 'key'>) => {
  if (LATIN.test(key)) return key.toLowerCase();

  return code.startsWith('Key') ? code.slice(3).toLowerCase() : key;
};

/** the press is a letter of somebody's words */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/** nobody has read what opened by itself this soon after it did */
export const UNREAD_MS = 400;

const LATIN = /^[a-z]$/iu;
