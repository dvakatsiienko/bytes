import type { Press } from '@/outbox/outbox.ts';

/**
 * The steps back and on that meant this edit, among the ones pressed after it. Once it is refused they mean nothing any more: sent
 * all the same, each would take back, or do again, some older edit that he never thought of.
 */
export const stepsBehind = (
  edit: Press,
  later: readonly Press[],
): readonly Press[] => {
  // a comment is taken back by no step
  if (doesOf(edit) === undefined) return [];
  const isUndo = doesOf(edit) === 'undo';
  const done = isUndo ? [] : [ edit ];
  let undone = isUndo ? [ edit ] : [];
  /** after new work there is nothing to do again: the edit itself, or one that came later */
  let work = isStep(doesOf(edit)) ? undefined : edit;
  const behind: Press[] = [];

  for (const press of later) {
    const does = doesOf(press);
    if (does === undefined) continue;
    if (!isStep(does)) {
      done.push(press);
      undone = [];
      work = press;
      continue;
    }
    const isBack = does === 'undo';
    // with none left it means one from before, and that one is saved
    const meant = (isBack ? done : undone).pop();
    if (meant === edit) behind.push(press);
    if (meant && isBack) undone.push(meant);
    else if (meant) done.push(meant);
    else if (isBack) undone.push(press);
    // without the refused one it would find one from before
    else if (work === edit) behind.push(press);
    else if (!work) done.push(press);
  }

  return behind;
};

const isStep = (does: string | undefined) => does === 'undo' || does === 'redo';
const doesOf = (press: Press) =>
  press.call === 'edit' ? press.body.does : undefined;
