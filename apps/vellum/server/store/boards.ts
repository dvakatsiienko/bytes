import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

/** the boards folder `asks.json` names, and what is read out of a board's text */

export const boardsDirOf = (jobDir: string, asks: { boards: string }) =>
  resolve(jobDir, asks.boards);

/** the asks a board holds a pin for */
export const pinsOf = (html: string) =>
  [ ...html.matchAll(pinId) ].map((match) => match.groups?.id ?? '');

/** a short content hash: the same board text is the same revision on every machine */
export const revisionOf = (html: string) =>
  createHash('sha1').update(html).digest('hex').slice(0, 8);

const pinId = /\bid="(?<id>ask-\d+)"/gu;
