import { applyEdit } from '../../layout/index.ts';
import type { Arrow, Colour, LetterSize } from '../../wire/index.ts';
import { DIMA, isPlaced } from '../../wire/index.ts';
import type { Parts } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';

/** how a part looks, one thing at a time; null is as always */
export type Wear =
  | { colour: Colour | null }
  | { letters: LetterSize | null }
  | { line: NonNullable<Arrow[ 'line' ]> | null }
  | { look: 'card' | 'pill' | null };

/** what becomes of a part that gets this look: it may grow for its words, and then all else stands on as it does */
export const grownBy = (
  file: Parts,
  { seen }: Pick<Drawn, 'seen'>,
  id: string,
  set: Wear,
) => {
  const then = applyEdit(
    new Map(file),
    { by: DIMA, does: 'change', id: 'his', part: id, set },
    {},
  );
  if ('refused' in then) return undefined;
  const [ was, is ] = [ file.get(id), then.canvas.get(id) ];
  if (!isPlaced(was) || !isPlaced(is) || was.size.join() === is.size.join())
    return undefined;

  return {
    hold:     seen.after(then.canvas).hold(),
    isLarger: is.size.some((side, axis) => side > (was.size[ axis ] ?? 0)),
  };
};
