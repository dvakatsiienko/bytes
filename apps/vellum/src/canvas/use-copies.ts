import { useEffect, useEffectEvent, useRef } from 'react';

import type { Highest, Hold } from '../../layout/index.ts';
import type { CanvasView } from '../../wire/index.ts';
import { editDrawing } from '@/canvas/client.ts';
import { copiedNow, copiesAt } from '@/canvas/copies.ts';
import type { Copied } from '@/canvas/copies.ts';
import type { Parts } from '@/canvas/place.ts';
import { ARROW_ALONE, NOT_SAVED } from '@/canvas/says.ts';
import type { useNote } from '@/canvas/use-note.ts';
import type { Drawn } from '@/canvas/view.ts';
import { outboxNow } from '@/outbox';

/** a copy of what he picked, beside it; then the copy is picked, so one more goes beside that one */
export const useCopies = (given: Given) => {
  const { copied, drawn, file, ids, name, setNote } = given;
  const picked = ids.join(' ');
  /** the copy he made last, until the server told its numbers: a press before that goes on from it all the same */
  const lastRef = useRef<Last>(undefined);
  const pickNew = useEffectEvent(() => {
    const last = lastRef.current;
    const made = last && copied?.[ last.edit ];
    if (!made) return;
    lastRef.current = undefined;
    // but for something he picked meanwhile
    if (picked === last.of) given.onMade(made);
  });
  useEffect(() => pickNew(), [ copied ]);

  return () => {
    const last = lastRef.current;
    const isOn =
      last?.of === picked &&
      !outboxNow().presses.some(
        ({ id, refused }) => id === last.edit && refused !== undefined,
      );
    const what = isOn ? last.what : copiedNow(drawn, file, ids);
    if (!what) return setNote({ says: ARROW_ALONE });
    // the section's own number may change yet
    if (what.roots.some((root) => given.isComing(root.in)))
      return setNote({ says: NOT_SAVED });
    const times = isOn ? last.times + 1 : 1;
    const { edit, hold } = copiesAt(
      drawn,
      file,
      what,
      { x: times * BESIDE_PX, y: times * BESIDE_PX },
      given.highest,
    );
    given.holdStill(hold);
    setNote(undefined);
    lastRef.current = {
      edit: editDrawing(name, edit),
      of:   picked,
      times,
      what,
    };
  };
};
/** right and down of the first one, so both are seen */
const BESIDE_PX = 20;

interface Last {
  edit:  string;
  /** what was picked as he made it */
  of:    string;
  /** how many times as far from the first one */
  times: number;
  what:  Copied;
}

interface Given {
  copied:    CanvasView[ 'copied' ] | undefined;
  drawn:     Drawn;
  file:      Parts;
  /** the numbers that were given before */
  highest:   Highest;
  /** nothing else moves for it, beside an open level */
  holdStill: (hold: Hold) => void;
  /** all that is picked */
  ids:       readonly string[];
  isComing:  (id: string | undefined) => boolean;
  name:      string;
  onMade:    (ids: readonly string[]) => void;
  setNote:   ReturnType<typeof useNote>[ 1 ];
}
