import { Button } from '@ui/kit/components/button';

import type { Note } from '@/blueprint/use-note.ts';

/** a line over the drawing: what his hand did, or could not, and the way back where it took something away */
export const SaidNote = (props: { note: Note | undefined; says: string }) => {
  const { note, says } = props;
  // what is under his hand now may be said over it
  const undo = note?.says === says ? note.onUndo : undefined;

  return (
    <output className = 'slab absolute bottom-20 left-1/2 z-20 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm wrap-anywhere'>
      { says }
      { undo ? (
        <Button
          className = 'key -my-1 -mr-1.5 h-8 rounded-lg px-3'
          size = 'sm'
          title = 'undo (⌘Z)'
          variant = 'ghost'
          onClick = { undo }>
          undo
        </Button>
      ) : null }
    </output>
  );
};

export const EmptyNote = () => (
  <p className = 'pointer-events-none absolute inset-0 grid place-items-center p-6 text-sm text-desk-ink'>
    <span>
      nothing is drawn here yet
      <span className = 'pointer-coarse:hidden'>
        : take a tool below, and drag
      </span>
    </span>
  </p>
);
