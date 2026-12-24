import type { Press } from '@/outbox/outbox.ts';

/**
 * The steps back and on that meant this edit, among the ones pressed after it. Once it is refused they mean nothing any more: sent
 * all the same, each would take back, or do again, some older edit that he never thought of.
 */
export const stepsBehind = (
  edit: Press,
  later: readonly Press[],
): readonly Press[] => {
  const isUndo = doesOf(edit) === 'undo';
  let done = isUndo ? [] : [ edit ];
  let undone = isUndo ? [ edit ] : [];
  const behind: Press[] = [];

  for (const press of later) {
    const does = doesOf(press);
    if (does === undefined) continue;
    if (does !== 'undo' && does !== 'redo') {
      done.push(press);
      undone = [];
      continue;
    }
    const isBack = does === 'undo';
    // with none left it means one from before, and that one is saved
    const meant = (isBack ? done : undone).pop();
    if (meant === edit) behind.push(press);
    if (meant && isBack) undone.push(meant);
    else if (meant) done.push(meant);
    else if (isBack) undone.push(press);
    else done = [ press ];
  }

  return behind;
};

const doesOf = (press: Press) =>
  press.call === 'edit' ? press.body.does : undefined;
