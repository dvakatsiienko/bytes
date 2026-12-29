import { useEffect, useEffectEvent, useMemo, useRef } from 'react';

import { holdWithout, ownMark } from '../../layout/index.ts';
import type { Hold } from '../../layout/index.ts';
import type { BlueprintPart, SeveralEdit } from '../../wire/index.ts';
import { editDrawing } from '@/blueprint/client.ts';
import { allBeside, rootsOf } from '@/blueprint/group.ts';
import type { Held } from '@/blueprint/hand.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Wear } from '@/blueprint/wear.ts';
import { isStep, outboxNow } from '@/outbox';

/**
 * Several parts picked at once, which the path has no room for, so a reload lets go of them. Whatever he does to them is one edit,
 * and says of each how he saw it: with one of them changed meanwhile none is.
 */
export const useSeveral = (given: Given) => {
  const { drawn, file, name, open, pick, picked, selected, setIds } = given;
  const { rects, seen } = drawn;
  const ids = useMemo(
    // one in a level he closed is out of his sight, and so of his hand
    () => (given.isOver ? NO_PARTS : given.ids.filter((id) => rects.has(id))),
    [ given.ids, given.isOver, rects ],
  );
  const roots = useMemo(() => rootsOf(file, ids), [ file, ids ]);
  const partOf = (id: string) => file.get(id) as BlueprintPart;
  const marksOf = (all: readonly string[]) =>
    Object.fromEntries(all.map((id) => [ id, ownMark(id, partOf(id)) ]));
  const marksNow = () => marksOf(ids);
  /** how each stood as he took them in hand: what an agent does to one meanwhile is named, and never gone over */
  const takenRef = useRef<SeveralEdit[ 'saw' ]>(undefined);
  const editAll = (
    edits: SeveralEdit[ 'edits' ],
    { hold, saw = marksNow() }: Partial<Taken> = {},
  ) => {
    // the server takes that step first, and the page can't know what it brings back
    if (outboxNow().presses.some((press) => isStep(press) && !press.refused)) {
      given.onWait();

      return undefined;
    }

    return editDrawing(name, { does: 'several', edits, saw }, { hold });
  };
  /** what a press with ⇧ or a frame adds to */
  const had = useMemo(
    () => (ids.length > 0 ? ids : picked === undefined ? NO_PARTS : [ picked ]),
    [ ids, picked ],
  );
  const pickAll = (all: readonly string[]) => {
    // its number may still be another one's
    const next = all.filter((id) => !given.coming?.includes(id));
    const [ first ] = next;
    pick(next.length === 1 ? first : undefined);
    if (next.length > 1) setIds(next);
  };
  const last = ids.length === 1 && given.ids.length > 1 ? ids[ 0 ] : undefined;
  const pickLast = useEffectEvent((id: string) => pick(id, true));
  useEffect(() => {
    if (last !== undefined) pickLast(last);
  }, [ last ]);

  return {
    had,
    ids,
    /** all of the level he is in */
    level: () => pickAll(allBeside(drawn, file, ids[ 0 ] ?? selected)),
    /** these, picked or not */
    move:  (moves: SeveralEdit[ 'edits' ]) =>
      editAll(moves, { saw: marksOf(moves.map(({ part }) => part)) }),
    pickAll,
    put: ({ others = [], ...first }: Held, hold: string | undefined) =>
      editAll(
        [ first, ...others ].flatMap(({ at, id, in: into, isPut }) =>
          // the first one says «put» for all of them
          isPut
            ? [
                {
                  at,
                  does: 'move' as const,
                  in:   into,
                  part: id,
                },
              ]
            : [],
        ),
        { hold, saw: takenRef.current },
      ),
    /** how all else stands aside without them, and the edit */
    remove: (): { edit: string | undefined; hold: Hold } => ({
      hold: holdWithout(file, open, roots, seen),
      edit: editAll(roots.map((id) => ({ does: 'delete', part: id }))),
    }),
    roots,
    /** they come into his hand */
    take: () => {
      takenRef.current = marksNow();
    },
    /** one more, or one less */
    toggle: (id: string) =>
      pickAll(
        had.includes(id) ? had.filter((one) => one !== id) : [ ...had, id ],
      ),
    wear: (set: Wear) => {
      const edits = ids
        .filter((id) => isOther(partOf(id), set))
        .map((id) => ({
          does: 'change' as const,
          part: id,
          set,
        }));
      if (edits.length > 0) editAll(edits);
    },
  };
};
const NO_PARTS: readonly string[] = [];

/** it can look so, and does not yet */
const isOther = (part: BlueprintPart, set: Wear) =>
  !('screen' in part) &&
  Object.entries(set).some(
    ([ field, value ]) => (part[ field as keyof BlueprintPart ] ?? null) !== value,
  );

interface Taken {
  /** the hold it ends */
  hold: string | undefined;
  saw:  SeveralEdit[ 'saw' ] | undefined;
}

interface Given {
  /** what he drew and the server has not told of */
  coming:   readonly string[] | undefined;
  drawn:    Drawn;
  file:     ReadonlyMap<string, BlueprintPart>;
  ids:      readonly string[];
  /** he picked one part or a comment since */
  isOver:   boolean;
  name:     string;
  /** a step back of his is on its way, so nothing is done yet */
  onWait:   () => void;
  open:     ReadonlySet<string>;
  pick:     (id: string | undefined, isInHand?: boolean) => void;
  /** the one part that is picked and is no arrow */
  picked:   string | undefined;
  selected: string | undefined;
  setIds:   (ids: readonly string[]) => void;
}
