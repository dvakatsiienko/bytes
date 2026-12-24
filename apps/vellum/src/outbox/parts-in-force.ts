import { applyEdit } from '../../layout/index.ts';
import type { Canvas, CanvasView } from '../../wire/index.ts';
import type { Press } from '@/outbox/outbox.ts';

/**
 * A drawing with his own edits in it that the file does not have yet, by the rules the server lands them by. One that can't
 * be, since its part is gone, changes nothing here: the server says so. The very same object when none of these edits it.
 */
export const partsWith = (
  parts: CanvasView[ 'parts' ],
  presses: readonly Press[],
): CanvasView[ 'parts' ] => {
  const edits = presses.flatMap((press) =>
    // what an undo takes back is in the server's log alone, and shows once it landed
    press.call === 'edit' &&
    press.body.does !== 'undo' &&
    press.body.does !== 'redo'
      ? [ press.body ]
      : [],
  );
  if (!parts || edits.length === 0) return parts;
  let canvas: Canvas = new Map(Object.entries(parts));

  for (const edit of edits) {
    const made = applyEdit(canvas, edit, {});
    if (!('refused' in made)) ({ canvas } = made);
  }

  return Object.fromEntries(canvas);
};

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
