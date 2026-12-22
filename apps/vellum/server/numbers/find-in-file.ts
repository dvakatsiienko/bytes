import { resolve } from '../../wire/index.ts';
import type { Address, Found } from '../../wire/index.ts';
import { readMarkup } from './markup.ts';

/**
 * A comment's element asked of the board's file, for a reader with no browser.
 * A template's words are not in there yet, and an imported board is another
 * file, so what the file can't tell is `unsure` and only the drawn board knows:
 * never «here» or «moved» where that one says the other.
 */
export const findInFile = (html: string, address: Address): FoundInFile => {
  const { body, tags } = readMarkup(html);
  const isTemplated = html.includes('{{') || IMPORT.test(html);
  if (!isTemplated) return resolve(body, address);
  if (!address.number) return { unsure: true };
  const found = resolve(body, address);
  if ('element' in found) return found;
  const isGone =
    !IMPORT.test(html) &&
    tags.some(({ number }) => number) &&
    tags.every(({ number }) => number?.value !== address.number);

  return isGone ? found : { unsure: true };
};

const IMPORT = /<dc-import\b/iu;

export type FoundInFile = Found | { unsure: true };
