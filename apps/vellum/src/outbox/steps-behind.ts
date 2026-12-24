import type { Press } from '@/outbox/outbox.ts';

/**
 * The steps back and on that he pressed after this edit, and that may have counted on it. Once it is refused none of them goes out:
 * each could take back, or do again, some older edit that he never thought of, and he can press it again. A step that is refused
 * is gone past, so more of the same go on.
 */
export const stepsBehind = (
  edit: Press,
  later: readonly Press[],
): readonly Press[] => {
  // a comment is taken back by no step
  if (edit.call !== 'edit') return [];
  const steps = later.filter(isStep);
  if (!isStep(edit)) return steps;
  const other = steps.findIndex((step) => doesOf(step) !== doesOf(edit));

  return other === -1 ? [] : steps.slice(other);
};

/** ⌘Z or ⇧⌘Z on a drawing */
export const isStep = (press: Press) =>
  doesOf(press) === 'undo' || doesOf(press) === 'redo';
const doesOf = (press: Press) =>
  press.call === 'edit' ? press.body.does : undefined;
