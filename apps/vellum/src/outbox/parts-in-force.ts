import { applyEdit, cornerBy } from '../../layout/index.ts';
import type {
  Canvas,
  CanvasView,
  CommentView,
  SeveralEdit,
} from '../../wire/index.ts';
import {
  isPlaced,
  partsNamedIn,
  spotMoved,
  spotNow,
} from '../../wire/index.ts';
import type { Press } from '@/outbox/outbox.ts';

/**
 * A drawing with his own edits in it that the file does not have yet, by the rules the server lands them by. One that can't
 * be, since its part is gone, changes nothing here: the server says so. The very same object when there is none.
 */
export const drawnWithEdits = <View extends Drawn>(
  view: View,
  presses: readonly Press[],
): View => {
  const { parts } = view;
  const edits = presses.flatMap((press) =>
    // what an undo takes back is in the server's log alone, and shows once it landed
    press.call === 'edit' &&
    press.body.does !== 'undo' &&
    press.body.does !== 'redo'
      ? [ press.body ]
      : [],
  );
  if (!parts || edits.length === 0) return view;
  let { comments } = view;
  const told: Canvas = new Map(Object.entries(parts));
  let canvas = told;

  for (const edit of edits) {
    // the server told of it already, or another of his would get its number
    const isNew = edit.does === 'add' || edit.does === 'copy';
    const made = edit.does === 'copy' ? view.copied : view.added;
    if (isNew && (!made || edit.id in made)) continue;
    const next = applyEdit(canvas, edit, view.given ?? {});
    if ('refused' in next) {
      // it stands in what the server told already, and one of his before it was laid over that anew
      if (edit.does === 'several' && isToldIn(told, edit)) {
        const anew = new Map(canvas);

        for (const id of Object.keys(edit.saw)) {
          const part = told.get(id);
          if (part) anew.set(id, part);
          else anew.delete(id);
        }
        canvas = anew;
      }
      continue;
    }
    ({ canvas } = next);

    for (const change of next.changes) {
      const by = cornerBy(change);
      // what is said on an empty spot of that section stands still
      if (by)
        comments = comments.map((comment) =>
          comment.spot && 'at' in comment.spot && comment.spot.in === change.id
            ? { ...comment, spot: spotMoved(comment.spot, by) }
            : comment,
        );
    }
    const { canvas: now } = next;
    // and one that holds to a part goes where that went
    comments = comments.map((comment) =>
      comment.spot && comment.near
        ? { ...comment, spot: spotNow(now, comment.spot, comment.near) }
        : comment,
    );
  }

  return { ...view, comments, parts: Object.fromEntries(canvas) };
};

/** all that he did to several parts is there */
const isToldIn = (told: Canvas, { edits }: SeveralEdit) =>
  edits.every((one) => {
    const part = told.get(one.part);
    if (one.does === 'delete') return !part;
    if (!part) return false;
    if (one.does === 'change')
      return Object.entries(one.set).every(
        ([ field, value ]) =>
          (part[ field as keyof typeof part ] ?? null) === value,
      );

    return (
      isPlaced(part) &&
      part.at.join() === one.at?.join() &&
      (part.in ?? null) === (one.in ?? null)
    );
  });

interface Drawn {
  /** none for what the page keeps: a new part shows there once the server is read again, for its number is the server's to give */
  added?:   CanvasView[ 'added' ];
  comments: readonly CommentView[] | CommentView[];
  copied?:  CanvasView[ 'copied' ];
  given?:   CanvasView[ 'given' ];
  parts:    CanvasView[ 'parts' ];
}

/** the parts with an edit of his that is held up */
export const partsEdited = (presses: readonly Press[]) =>
  new Set(
    presses.flatMap((press) =>
      press.call === 'edit' && press.refused === undefined
        ? partsNamedIn(press.body)
        : [],
    ),
  );
