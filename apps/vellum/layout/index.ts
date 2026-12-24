export { rectsOf } from './arrows.ts';
export type { Rect } from './arrows.ts';
export { faultsOf, sayFault } from './check.ts';
export { digParts } from './dig-parts.ts';
export { drawParts } from './draw-parts.ts';
export {
  applyEdit,
  applyUndo,
  drawingOf,
  highestOf,
  isIn,
  looseArrows,
} from './edit.ts';
export type { Applied, Change, Highest } from './edit.ts';
export {
  besideGrown,
  crowdsSeen,
  faultsSeen,
  LEAST_SEEN,
  levelsAround,
  levelsFor,
  MOST_PARTS,
  openSize,
  seenWith,
  tooFull,
} from './levels.ts';
export type { Seen } from './levels.ts';
export {
  closedSize,
  largestLetters,
  LETTERS,
  saysBoard,
  SIGN,
  sizeFor,
  titleSize,
} from './part-size.ts';
export type { Shapes } from './part-size.ts';
export { boardsNamedIn } from './parts-file.ts';
export { readOrder } from './reading-order.ts';
export { spotFor, spotOf, tidyParts, tooLong } from './tidy.ts';
export { linesIn, routesOf } from './routes.ts';
export type { Route } from './routes.ts';
export { FACES, widthOf } from './words-width.ts';
export type { Face } from './words-width.ts';
