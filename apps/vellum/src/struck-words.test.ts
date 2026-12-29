import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** the page as one line of text, so a sentence broken over two lines of code is found too */
const page = globSync('**/*.{ts,tsx}', { cwd: import.meta.dirname })
  .filter((file) => !file.includes('.test.'))
  .map((file) => readFileSync(join(import.meta.dirname, file), 'utf8'))
  .join('\n')
  .replaceAll(/\s+/gu, ' ');

/** what dima struck off the page as over-explaining: a part of each sentence */
const STRUCK = [
  'the designer marks it anew',
  'You can answer below meanwhile',
  'its replies are cleared',
  'the designer took it away',
  'the others go on without it',
  'it goes with the next send',
  'saves it as a comment that stays',
  'nothing left to tick',
  'nothing to tick yet',
  'the old one stands until',
  'what you sent before still counts',
  'your old words stand',
  'the tick sends your new answer',
  'the designer still has your old answer',
  'until you tick the new one',
  'they go with the last tick',
  "vellum's server is gone",
  'the rest is not sent yet',
  'it waits here',
  'it may be one you took back',
  'click what you mean; ',
  'press <KeyCaps',
  'this goes under it as your answer',
  'with your words in mind',
  'set aside: ',
  'your answer opens it again',
  'saves it under your comment',
  'asks for another proposal with them in mind',
  'starts a new line`',
  'Drop or paste pictures here too',
  'your browser has no room to keep',
  'is kept, also when you close this page',
  'The browser does not have all of it',
  'where its elements take comments',
  'the page goes on by itself when it is back',
  'it goes by itself once that is over',
  'wakes the agent that listens',
  'when something in it last changed',
  'a design is a folder with',
  'fix the file it names',
  'the rest of vellum still works',
];

/** what stands in the place of the longer ones, word for word */
const SHORT = [
  "'its spot is gone'",
  "'its screen is gone'",
  '<span>cleared</span>',
  'called <Time at = { at } />, waits for an agent',
  "'the local server does not answer'",
  "'leave this page open'",
  'there is no comment { openComment } <',
  '> no comments yet <',
  'read already: saved as answer',
  '> typed before the newest question <',
  "'add to it' : 'your answer'",
  "'a reload loses these words'",
  "'last change'",
  '>no designs yet<',
  '> click what you mean <',
];

/** he struck these too, or the list did, and they were decided to stay */
const KEPT = [
  'an option; ticked, it still goes in those words',
  'your words stay in their line',
  'it lies on ${',
  'on it now, not inside it',
];

it('says none of what dima struck off the page, and the short words as he has them', () => {
  expect(STRUCK.filter((words) => page.includes(words))).toEqual([]);
  expect([ ...SHORT, ...KEPT ].filter((words) => !page.includes(words))).toEqual(
    [],
  );
});
