import { resolve } from '../../wire/index.ts';
import type { Address, Found } from '../../wire/index.ts';
import { readMarkup } from './markup.ts';

/**
 * A comment's element asked of the screen's file, for a reader with no browser.
 * A template's words are not in there yet, and an imported screen is another
 * file, so what the file can't tell is `unsure` and only the drawn screen knows:
 * never «here» or «moved» where that one says the other.
 */
export const findInFile = (html: string) => {
  const { body, tags } = readMarkup(html);
  const hasImports = IMPORT.test(html);
  const isTemplated = hasImports || html.includes('{{');
  const numbers = new Set(tags.flatMap(({ number }) => number?.value ?? []));

  return (address: Address): FoundInFile => {
    if (!isTemplated) return resolve(body, address);
    if (!address.number) return { unsure: true };
    const found = resolve(body, address);
    if ('element' in found) return found;
    const isGone =
      !hasImports && numbers.size > 0 && !numbers.has(address.number);

    return isGone ? found : { unsure: true };
  };
};

const IMPORT = /<dc-import\b/iu;

export type FoundInFile = Found | { unsure: true };
