/** the keys of a page: one listener, and one place that says who has which key */
export {
  capsOf,
  goesOutOfScreen,
  hintOf,
  isKeyOf,
  listOf,
  spokenOf,
} from './table.ts';
export type { KeyAct, KeyGroup, KeyPage, Way } from './table.ts';
export { listenForKeys, useKeys } from './use-keys.ts';
export { isArrowTool, TOOLS } from './who-takes.ts';
export type { ArrowTool, EndMove, Mode, Tool } from './who-takes.ts';
