import { type ReactNode, useRef } from 'react';
import { DragDropProvider } from '@dnd-kit/react';

import type { Engine, Lang } from '@/api.ts';
import { chainAfterDrag, isDropUndone } from '@/chain.ts';

// the drag that reorders a language's chain
export const ChainBoard = (props: ChainBoardProps) => {
  // the language the held card was taken in: browser back can change the page under it, and the same engine's card there
  // is the one dnd-kit then holds
  const heldIn = useRef<Lang>(undefined);
  // the order before a drag moved anything, and whose it is. undefined: nothing moved yet
  const before = useRef<{ chain: Engine[]; lang: Lang }>(undefined);

  return (
    <DragDropProvider
      // react owns the order through the whole drag: move() on every drag-over, the snapshot back on a
      // cancel or an undone drop. applying it only on drop fought dnd-kit's optimistic dom reorder (the page and the
      // ranks disagreed after a keyboard drag)
      onDragEnd = { (event, manager) => {
        const { current: was } = before;
        before.current = undefined;
        const { nativeEvent: drop, operation } = event;
        // dnd-kit's own point is a frame behind a quick release
        const isOver = isOverChain(
          props.lang,
          drop instanceof PointerEvent
            ? { x: drop.clientX, y: drop.clientY }
            : operation.position.current,
        );
        if (!was) return;
        if (was.lang === props.lang && !isDropUndone(event, isOver)) return;
        // the last move may still wait for its render: undone before it, react sees no change and dnd-kit's stays
        const { resume } = event.suspend();
        void manager.renderer.rendering.then(() => {
          props.onChain(was.lang, was.chain);
          resume();
        });
      } }
      onDragOver = { (event) => {
        const { chain, lang } = props;
        // dnd-kit's own reorder is stopped with it
        if (heldIn.current !== lang) return event.preventDefault();
        const after = chainAfterDrag(lang, chain, event);
        if (after.join() === chain.join()) return;
        before.current ??= { chain, lang };
        props.onChain(lang, after);
      } }
      onDragStart = { () => {
        heldIn.current = props.lang;
      } }>
      { props.children }
    </DragDropProvider>
  );
};

// the pointer inside the chain's own box: the card in hand covers what lies under it
const isOverChain = (lang: Lang, point: { x: number; y: number }) => {
  const box = document.querySelector(`#col-${ lang }`)?.getBoundingClientRect();

  return (
    box !== undefined &&
    box.left <= point.x &&
    point.x <= box.right &&
    box.top <= point.y &&
    point.y <= box.bottom
  );
};

interface ChainBoardProps {
  chain:    Engine[];
  children: ReactNode;
  lang:     Lang;
  onChain:  (lang: Lang, chain: Engine[]) => void;
}
