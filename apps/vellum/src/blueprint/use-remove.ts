import { useEffect, useEffectEvent, useRef } from 'react';

import { holdWithout } from '../../layout/index.ts';
import type { Hold } from '../../layout/index.ts';
import { blueprintPath } from '../../wire/index.ts';
import { editDrawing } from '@/blueprint/client.ts';
import type { Parts } from '@/blueprint/place.ts';
import type { useNote } from '@/blueprint/use-note.ts';
import type { useSeveral } from '@/blueprint/use-several.ts';
import type { Drawn } from '@/blueprint/view.ts';
import { isUnder } from '@/nav';
import { isStep, outboxNow } from '@/outbox';

/** what he throws away, and the way back: a step he takes back, and what is picked after it */
export const useRemove = (given: Given) => {
  const { drawn, file, name, open, pick, selected, setNote, several } = given;
  const { seen } = drawn;
  /** the part that was picked as he took a step back */
  const steppedRef = useRef<string>(undefined);
  const step = (does: 'redo' | 'undo', edit?: string) => {
    // «deleted» is over once it is back
    setNote(undefined);
    steppedRef.current = selected;
    editDrawing(name, { does, ...(edit !== undefined && { edit }) });
    if (edit !== undefined) given.toDesk();
  };
  const sayDeleted = (edit: string) =>
    setNote({ onUndo: () => step('undo', edit), says: 'deleted' });
  const removePart = (id: string, was?: string) => {
    const arrows = seen.bundles.get(seen.drawnAs(id))?.length ?? 1;
    if (arrows > 1)
      return setNote({
        of:   id,
        says: `${ arrows } arrows run as one here: open the part they lead into to delete one`,
      });
    given.holdStill(holdWithout(file, open, [ id ], seen));
    const edit = editDrawing(name, { does: 'delete', part: id, was });
    if (isUnder(blueprintPath(name))) pick(undefined);
    sayDeleted(edit);
  };
  const letGoOfGone = useEffectEvent(() => {
    const stepped = steppedRef.current;
    // once no step of his is on its way it goes by another's hand, and that is told
    if (!outboxNow().presses.some(isStep)) steppedRef.current = undefined;
    if (selected === undefined || stepped !== selected) return;
    if (!file.has(selected)) pick(undefined);
  });
  useEffect(() => letGoOfGone(), [ file ]);

  return {
    /** all that is picked */
    remove: () => {
      if (several.ids.length > 0) {
        const { edit, hold } = several.remove();
        if (edit === undefined) return;
        given.holdStill(hold);
        // they stay his pick: refused, or taken back, they are there again as he had them
        sayDeleted(edit);
      } else if (selected !== undefined && file.has(selected))
        removePart(selected);
    },
    removePart,
    step,
  };
};

interface Given {
  drawn:     Drawn;
  file:      Parts;
  /** nothing else moves for it, beside an open level */
  holdStill: (hold: Hold) => void;
  name:      string;
  open:      ReadonlySet<string>;
  pick:      (id: string | undefined) => void;
  selected:  string | undefined;
  setNote:   ReturnType<typeof useNote>[ 1 ];
  several:   Pick<ReturnType<typeof useSeveral>, 'ids' | 'remove'>;
  toDesk:    () => void;
}
