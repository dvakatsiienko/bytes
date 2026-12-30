import type { Address, Part } from '../../wire/index.ts';
import { addressOf, isSameDecision, pinFor } from '../../wire/index.ts';
import { readMarkup } from './markup.ts';

/**
 * The elements of a screen an agent can mean by one word or a few: a hidden
 * number, an id, `@12` for the twelfth element of the file, or words that stand
 * on it. Of elements inside each other with the same words, the innermost.
 */
export const findElements = (html: string, said: string): FoundElement[] => {
  const { body } = readMarkup(html);
  const parts = allIn(body);
  const place = /^@(?<place>\d+)$/u.exec(said)?.groups?.place;
  const exact = place
    ? parts.slice(Number(place) - 1, Number(place))
    : parts.filter(({ attrs, number }) => number === said || attrs.id === said);
  const pinned = parts.filter(
    ({ attrs }) => attrs.id && isSameDecision(attrs.id, said),
  );
  const words = said.toLowerCase();
  const holds = (part: Part) =>
    [ part.text, ...Object.values(part.attrs) ].some((text) =>
      text.replaceAll(/\s+/gu, ' ').toLowerCase().includes(words),
    );
  const found =
    exact.length > 0
      ? exact
      : pinned.length > 0
        ? pinned
        : parts.filter((part) => holds(part) && !part.children.some(holds));
  const whole = found.filter(
    ({ text }) => text.replaceAll(/\s+/gu, ' ').trim().toLowerCase() === words,
  );

  return (whole.length > 0 ? whole : found).map((part) => ({
    address: addressOf(part),
    handle:
      part.number && isOwn(parts, part)
        ? part.number
        : `@${ parts.indexOf(part) + 1 }`,
  }));
};

/** the element that carries a decision's pin; with the pin gone, the whole screen */
export const addressOfPin = (html: string, pin: string) => {
  const parts = allIn(readMarkup(html).body);
  const id = pinFor(
    parts.flatMap(({ attrs }) => attrs.id ?? []),
    pin,
  );
  const part =
    (id === undefined
      ? undefined
      : parts.find(({ attrs }) => attrs.id === id)) ?? parts[ 0 ];

  return part && addressOf(part);
};

/** a block copied by hand carries its number along */
const isOwn = (parts: readonly Part[], part: Part) =>
  parts.filter(({ number }) => number === part.number).length === 1;

const allIn = (part: Part): Part[] =>
  part.children.flatMap((child) => [ child, ...allIn(child) ]);

interface FoundElement {
  address: Address;
  /** what names it alone */
  handle:  string;
}
