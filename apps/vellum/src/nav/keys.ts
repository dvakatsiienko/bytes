/** the letter a press means, whatever the layout: with a Ukrainian one, or Caps Lock, the key types another sign */
export const letterOf = ({
  code,
  key,
}: Pick<KeyboardEvent, 'code' | 'key'>) => {
  if (LATIN.test(key)) return key.toLowerCase();

  return code.startsWith('Key') ? code.slice(3).toLowerCase() : key;
};

const LATIN = /^[a-z]$/iu;
