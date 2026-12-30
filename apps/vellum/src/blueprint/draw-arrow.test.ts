import { expect, it } from 'vitest';

import type { BlueprintPart } from '../../wire/index.ts';
import {
  endAt,
  endsOfDrag,
  inFile,
  looseAt,
  placeAt,
} from '@/blueprint/draw-arrow.ts';
import { drawnWith } from '@/blueprint/view.ts';

const at = (
  x: number,
  y: number,
  w: number,
  h: number,
  more: object = {},
): BlueprintPart => ({
  at:   [ x, y ],
  size: [ w, h ],
  text: '',
  ...more,
});
const FILE = new Map<string, BlueprintPart>([
  [ 'b2', at(0, 0, 640, 440, { text: 'page' }) ],
  [ 'b1', at(40, 80, 200, 300) ],
  [ 's1', at(800, 0, 400, 300, { text: 'a section' }) ],
  [ 'b3', at(16, 50, 100, 52, { in: 's1' }) ],
  [ 's2', at(800, 400, 240, 72, { level: true, text: 'closed' }) ],
  [ 'b4', at(1064, 400, 120, 72) ],
  [ 's3', at(0, 1000, 2800, 300, { text: 'a wide section' }) ],
]);
const drawn = drawnWith(FILE, new Set());

it.each([
  [ 'a part on a page', [ 100, 200 ], 8, undefined, 'b1' ],
  [ '3 px beside that part', [ 37, 200 ], 8, undefined, 'b1' ],
  [ 'the room of the page', [ 400, 200 ], 8, undefined, 'b2' ],
  [ 'the room of the page, from a part on it', [ 400, 200 ], 8, 'b1', undefined ],
  [ 'the edge of the page, from a part on it', [ 636, 200 ], 8, 'b1', 'b2' ],
  [ 'the room of a section', [ 1100, 200 ], 8, 'b1', 's1' ],
  [ 'the room of a section, from a part in it', [ 1100, 200 ], 8, 'b3', undefined ],
  [ 'far out, a section’s title over a part', [ 830, 20 ], 40, undefined, 's1' ],
  [ 'far out, a closed level beside a part', [ 1030, 440 ], 40, undefined, 's2' ],
  [ 'the desk', [ 700, 700 ], 8, undefined, undefined ],
] as const)('an arrow let go over %s', (_, [ x, y ], slack, from, end) => {
  expect(endAt(drawn, { x, y }, slack, from)).toBe(end);
});

it.each([
  [ 'on the right side of a box', 'b4', [ 1184, 418 ], false, 'right 25' ],
  [
    '6 px beside its flat top, straight over that spot',
    'b4',
    [ 1100, 394 ],
    false,
    'top 30',
  ],
  [ '7 px inside', 'b4', [ 1124, 465 ], false, 'bottom 50' ],
  [ 'further inside', 'b4', [ 1124, 440 ], false, undefined ],
  [ 'with ⇧ near its middle', 'b4', [ 1130, 440 ], true, 'centre' ],
  [ 'with ⇧ near a side', 'b4', [ 1080, 430 ], true, 'left 50' ],
  [ 'with ⇧ and no part', 'b9', [ 0, 0 ], true, undefined ],
  [ 'on a wide top, between two percents', 's3', [ 1246, 1000 ], false, 'top 44' ],
] as const)(
  'an end let go %s has its place',
  (_, id, [ x, y ], isSticky, place) => {
    expect(placeAt(drawn, id, { x, y }, 8, isSticky)).toBe(place);
  },
);

it('far out a small part still has an inside, where an end is free', () => {
  expect(placeAt(drawn, 'b4', { x: 1124, y: 440 }, 40)).toBeUndefined();
  expect(placeAt(drawn, 'b4', { x: 1124, y: 370 }, 40)).toBe('top 50');
});

it.each([
  [ 'a part to the desk', [ 1100, 440 ], [ 700, 700 ], 'b4', '700,700' ],
  [ 'the desk to a part', [ 700, 700 ], [ 1100, 440 ], '700,700', 'b4' ],
  [ 'the desk to the desk', [ 700, 700 ], [ 760, 640 ], '700,700', '760,640' ],
  [
    'a part to the room of its section',
    [ 830, 70 ],
    [ 1100, 200 ],
    'b3',
    '300,200 in s1',
  ],
  [
    'the room of a section to a part in it',
    [ 1100, 200 ],
    [ 830, 70 ],
    '300,200 in s1',
    'b3',
  ],
  [
    'the room of a section, both',
    [ 1100, 200 ],
    [ 1000, 250 ],
    '300,200 in s1',
    '200,250 in s1',
  ],
  [
    'a section’s room to a part beside it',
    [ 1100, 200 ],
    [ 1100, 440 ],
    's1',
    'b4',
  ],
  [ 'the room of a page to a part on it', [ 400, 200 ], [ 100, 200 ], 'b2', 'b1' ],
  [ 'the desk to a section’s room', [ 700, 700 ], [ 1100, 200 ], '700,700', 's1' ],
] as const)('a drag from %s joins just that', (_, from, to, start, end) => {
  const [ a, b ] = [ from, to ].map(([ x, y ]) => ({ x, y })) as [Spot, Spot];
  expect(
    endsOfDrag(drawn, endAt(drawn, a, 8), { from: a, slack: 8, to: b }),
  ).toEqual({ from: start, to: end });
});

interface Spot {
  x: number;
  y: number;
}

it('a drag over empty room that comes back to where it began leaves nothing', () => {
  const from = { x: 700, y: 700 };
  const dragTo = (x: number, y: number) =>
    endsOfDrag(drawn, undefined, { from, slack: 8, to: { x, y } });
  expect(dragTo(702, 701)).toBeUndefined();
  expect(dragTo(740, 700)).toEqual({ from: '700,700', to: '740,700' });
});

it.each([
  [ 'a box', 'b4', [ 1080, 440 ], [ 1160, 440 ]],
  [ 'a page others stand on', 'b2', [ 400, 200 ], [ 500, 300 ]],
  [ 'a closed level', 's2', [ 1020, 450 ], [ 1000, 430 ]],
] as const)('a drag from %s back onto it joins nothing', (_, id, from, to) => {
  const [ a, b ] = [ from, to ].map(([ x, y ]) => ({ x, y })) as [Spot, Spot];
  expect(endsOfDrag(drawn, id, { from: a, slack: 8, to: b })).toBeUndefined();
});

it('beside an open level a loose end stays right where he lets go of it, in the file too', () => {
  const file = new Map(FILE).set('b9', at(0, 0, 900, 700, { in: 's2' }));
  const open = drawnWith(file, new Set([ 's2' ]));
  expect(looseAt(open, { x: 1300, y: 1700 })).toBe('1300,1700');
  expect(inFile(open, '1300,1700')).toBe('1300,1700');
});
