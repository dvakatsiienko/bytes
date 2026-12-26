import { TOOLS } from '@/keys/who-takes.ts';

const LETTERS = TOOLS.map(([ name, letter ]): KeyRow => [ letter, name ]);

/** what `?` shows on each page: a press as he makes it, its keys with a space between, and what it does in words of one line */
export const LISTED = {
  asks: [
    {
      title: 'answer',
      rows:  [
        [ '1–9', 'pick an option' ],
        [ '0', 'you decide' ],
        [ '⏎', 'tick' ],
        [ '⌘ ⏎', 'send now, or hold the tick' ],
      ],
    },
    {
      title: 'look around',
      rows:  [
        [ 'j', 'next ask' ],
        [ 'k', 'previous ask' ],
        [ 's', 'settled asks: show, hide' ],
        [ 'p', 'the panel: show, hide' ],
        [ 'c', 'comment on what you click' ],
        [ 'esc', 'back to panning' ],
      ],
    },
  ],
  canvas: [
    {
      title: 'pick',
      rows:  [
        [ 'arrows', 'the next part that way' ],
        [ '⇧ click', 'one part more, or less' ],
        [ '⌘ a', 'all parts of this level' ],
        [ '⏎', 'write in it, or open it' ],
        [ '⌥ ⏎', 'write a section’s name' ],
        [ '.', 'its colour, letters, look' ],
        [ 'esc', 'come back out' ],
      ],
    },
    {
      title: 'change',
      rows:  [
        [ '⌥ arrows', 'move it; hold it for faster' ],
        [ '⌥ ⇧ arrows', 'resize it; hold it for faster' ],
        [ '⌫', 'delete' ],
        [ '⌘ z', 'undo' ],
        [ '⇧ ⌘ z', 'redo' ],
      ],
    },
    {
      title: 'draw',
      rows:  [
        [ 'v', 'select' ],
        [ 'h', 'the hand: drag the view' ],
        ...LETTERS,
        [ '⏎', 'put it in the middle' ],
        [ '⇧ drag', 'equal sides' ],
      ],
    },
    {
      title: 'the picked part’s arrow',
      rows:  [
        [ 'tab', 'onto it, its start, its end' ],
        [ 'arrows', 'its end to another part' ],
        [ '⌥ arrows', 'along the part’s edge' ],
        [ '⌥ ⇧ arrows', 'to a middle of the edge' ],
        [ '⏎', 'keep it there' ],
        [ '⌥ ⌫', 'let vellum pick the place' ],
      ],
    },
    {
      title: 'look around',
      rows:  [
        [ '⇧ arrows', 'move the view' ],
        [ '+', 'zoom in' ],
        [ '-', 'zoom out' ],
        [ 'f', 'the whole drawing' ],
        [ 'x', 'close the part you opened' ],
        [ '⇧ x', 'close them all' ],
      ],
    },
    {
      title: 'comments',
      rows:  [
        [ 'c', 'comment on what you click' ],
        [ 'p', 'the list: show, hide' ],
        [ 'j', 'next comment' ],
        [ 'k', 'previous comment' ],
        [ '⏎', 'answer; on a question, tick' ],
        [ '⌘ ⏎', 'tick and send now' ],
        [ '⇧ a', 'ask for another proposal' ],
        [ '⇧ r', 'settle or resolve it' ],
      ],
    },
  ],
  comments: [
    {
      title: 'answer',
      rows:  [
        [ '⏎', 'answer; on a question, tick' ],
        [ '⌘ ⏎', 'send now, or hold the tick' ],
        [ 'a', 'ask for another proposal' ],
        [ 'r', 'settle or resolve it' ],
      ],
    },
    {
      title: 'look around',
      rows:  [
        [ 'j', 'next comment' ],
        [ 'k', 'previous comment' ],
        [ 'p', 'the panel: show, hide' ],
        [ 'c', 'comment on what you click' ],
        [ 'esc', 'back to panning' ],
      ],
    },
  ],
} as const satisfies Record<string, readonly KeyGroup[]>;

type KeyRow = readonly [press: string, does: string];
export interface KeyGroup {
  rows:  readonly KeyRow[];
  title: string;
}
