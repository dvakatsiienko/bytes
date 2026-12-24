import { applyEdit, cornerBy } from '../../layout/index.ts';
import type { Canvas, CanvasView, CommentView } from '../../wire/index.ts';
import { spotMoved, spotNow } from '../../wire/index.ts';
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
  let canvas: Canvas = new Map(Object.entries(parts));

  for (const edit of edits) {
    // the server told of it already, or another of his would get its number
    if (edit.does === 'add' && (!view.added || edit.id in view.added)) continue;
    const made = applyEdit(canvas, edit, view.given ?? {});
    if ('refused' in made) continue;
    ({ canvas } = made);

    for (const change of made.changes) {
      const by = cornerBy(change);
      // what is said on an empty spot of that section stands still
      if (by)
        comments = comments.map((comment) =>
          comment.spot && 'at' in comment.spot && comment.spot.in === change.id
            ? { ...comment, spot: spotMoved(comment.spot, by) }
            : comment,
        );
    }
    const { canvas: now } = made;
    // and one that holds to a part goes where that went
    comments = comments.map((comment) =>
      comment.spot && comment.near
        ? { ...comment, spot: spotNow(now, comment.spot, comment.near) }
        : comment,
    );
  }

  return { ...view, comments, parts: Object.fromEntries(canvas) };
};

interface Drawn {
  /** none for what the page keeps: a new part shows there once the server is read again, for its number is the server's to give */
  added?:   CanvasView[ 'added' ];
  comments: readonly CommentView[] | CommentView[];
  given?:   CanvasView[ 'given' ];
  parts:    CanvasView[ 'parts' ];
}

/** the parts with an edit of his that is held up */
export const partsEdited = (presses: readonly Press[]) =>
  new Set(
    presses.flatMap((press) =>
      press.call === 'edit' &&
      'part' in press.body &&
      typeof press.body.part === 'string' &&
      press.refused === undefined
        ? [ press.body.part ]
        : [],
    ),
  );
