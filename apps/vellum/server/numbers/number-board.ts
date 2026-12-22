import { randomInt } from 'node:crypto';

import { findBySigns, NUMBER, signAddressOf } from '../../wire/index.ts';
import { readMarkup } from './markup.ts';
import type { Markup, Tag } from './markup.ts';
import { pairUp } from './put-back.ts';

/**
 * A board's text with a number on every element a comment can point at. A number
 * stays for the element's whole life; nothing but that attribute is touched.
 * `before` is the same board as the last round left it.
 */
export const numberBoard = (html: string, before?: string): Numbered => {
  const now = readMarkup(html);
  const last = before === undefined ? undefined : readMarkup(before);
  const known = new Set(
    last?.tags.flatMap(({ number }) => number?.value ?? []),
  );
  const hasNone = now.tags.every(({ number }) => !isNumber(number?.value));
  const wanted = hasNone && last ? putBack(now, last) : settleTwins(now, last);
  const used = new Set([ ...known, ...wanted.values() ]);
  const counts = { fresh: 0, kept: 0, putBack: 0 };
  let text = html;

  // from the end, so the places before it stay true
  for (const tag of now.tags.toReversed()) {
    const kept = wanted.get(tag);
    if (kept === undefined) counts.fresh += 1;
    else if (hasNone) counts.putBack += 1;
    else counts.kept += 1;
    const number = kept ?? newNumber(used);
    if (number === tag.number?.value) continue;
    const attribute = `${ NUMBER }="${ number }"`;
    text = tag.number
      ? text.slice(0, tag.number.start) + attribute + text.slice(tag.number.end)
      : `${ text.slice(0, tag.nameEnd) } ${ attribute }${ text.slice(tag.nameEnd) }`;
  }

  return { ...counts, text };
};

/** the whole file lost them: each goes back where the element surely is */
const putBack = (now: Markup, last: Markup) => {
  const tagOf = new Map(now.tags.map((tag) => [ tag.part, tag ]));
  const pairs = pairUp(
    last.tags.map(({ part }) => part),
    now.tags.map(({ part }) => part),
    now.body,
  );
  const wanted = new Map<Tag, string>();

  for (const [ from, to ] of pairs) {
    const tag = tagOf.get(to);
    if (tag && from.number) wanted.set(tag, from.number);
  }

  return wanted;
};

/** a copied block brought its number along: the element of the last round keeps it, the copy gets its own */
const settleTwins = (now: Markup, last: Markup | undefined) => {
  const wanted = new Map<Tag, string>();
  const sharing = Map.groupBy(
    now.tags.filter(({ number }) => isNumber(number?.value)),
    ({ number }) => number?.value ?? '',
  );

  for (const [ number, tags ] of sharing) {
    const old = last?.tags.find((tag) => tag.number?.value === number);
    const found = old && findBySigns(now.body, signAddressOf(old.part));
    const keeper =
      tags.length === 1
        ? tags[ 0 ]
        : tags.find(
            ({ part }) => found && 'element' in found && found.element === part,
          );
    if (keeper) wanted.set(keeper, number);
  }

  return wanted;
};

/** the board's text as the designer wrote it */
export const withoutNumbers = (html: string) =>
  html.replaceAll(new RegExp(` ${ NUMBER }="[^"]*"`, 'gu'), '');

/** short and random, so one that is gone never comes back and no list of old ones is kept */
const newNumber = (used: Set<string>): string => {
  const number = Array.from({ length: LENGTH }, (_, index) =>
    LETTERS.charAt(randomInt(index === 0 ? 26 : LETTERS.length)),
  ).join('');
  if (used.has(number)) return newNumber(used);
  used.add(number);

  return number;
};

const isNumber = (value: string | undefined) =>
  value !== undefined && SHAPE.test(value);
const LENGTH = 6;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SHAPE = /^[a-z][a-z0-9]{5}$/u;

export interface Numbered {
  fresh:   number;
  kept:    number;
  putBack: number;
  text:    string;
}
