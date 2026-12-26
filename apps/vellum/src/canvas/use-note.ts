import { useEffect, useState } from 'react';

/** what is said over the drawing for a moment */
export const useNote = () => {
  const [ note, setNote ] = useState<Note>();
  useEffect(() => {
    if (note === undefined) return;
    const late = setTimeout(
      () => setNote(undefined),
      note.onUndo ? UNDO_MS : NOTE_MS,
    );

    return () => clearTimeout(late);
  }, [ note ]);

  return [ note, setNote ] as const;
};
/** long enough to be read */
const NOTE_MS = 5000;
/** and to go there with the mouse */
const UNDO_MS = 8000;

export interface Note {
  /** what it is said of: a part he picked, or the comment that is open; none for one that is gone */
  of?:     string;
  /** it took something away, and this brings it back */
  onUndo?: () => void;
  says:    string;
}
