/**
 * The hidden number each element of a board carries in the board's own file, so
 * a comment finds its element again: written when a round is announced, put back
 * when a file lost them all, never shown.
 */
export { inCopies } from './copies.ts';
export { addressOfPin, findElements } from './find-elements.ts';
export { findInFile } from './find-in-file.ts';
export { changesOf, noteLastRound } from './last-round.ts';
export { numberJob, restoreBoards } from './number-job.ts';
