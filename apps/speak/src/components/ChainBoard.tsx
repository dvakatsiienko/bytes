import { type ReactNode, useRef } from 'react';
import { DragDropProvider } from '@dnd-kit/react';

import { type Config, LANGS } from '@/api.ts';
import { chainAfterDrag, isDropUndone } from '@/chain.ts';

// the drag that reorders a language's chain
export const ChainBoard = (props: ChainBoardProps) => {
  // the order before a drag moved anything; undefined: nothing moved yet
  const chainBefore = useRef<Config[ 'chain' ]>(undefined);

  return (
    <DragDropProvider
      // react owns the order through the whole drag: move() on every drag-over, the snapshot back on a
      // cancel or an undone drop. applying it only on drop fought dnd-kit's optimistic dom reorder (the page and the
      // ranks disagreed after a keyboard drag)
      onDragEnd = { (event, manager) => {
        const { current: chain } = chainBefore;
        chainBefore.current = undefined;
        const { nativeEvent: drop, operation } = event;
        // dnd-kit's own point is a frame behind a quick release
        const section = sectionAt(
          drop instanceof PointerEvent
            ? { x: drop.clientX, y: drop.clientY }
            : operation.position.current,
        );
        if (!(chain && isDropUndone(event, section))) return;
        // the last move may still wait for its render: undone before it, react sees no change and dnd-kit's stays
        const { resume } = event.suspend();
        void manager.renderer.rendering.then(() => {
          props.onChain(chain);
          resume();
        });
      } }
      onDragOver = { (event) => {
        const chain = chainAfterDrag(props.chain, event);
        if (JSON.stringify(chain) === JSON.stringify(props.chain)) return;
        chainBefore.current ??= props.chain;
        props.onChain(chain);
      } }>
      { props.children }
    </DragDropProvider>
  );
};

// the language section under the pointer, by its own box: the card in hand covers what lies under the pointer
const sectionAt = (point: { x: number; y: number }) =>
  LANGS.find(([ lang ]) => {
    const box = document.querySelector(`#col-${ lang }`)?.getBoundingClientRect();

    return (
      box &&
      box.left <= point.x &&
      point.x <= box.right &&
      box.top <= point.y &&
      point.y <= box.bottom
    );
  })?.[ 0 ];

interface ChainBoardProps {
  chain:    Config[ 'chain' ];
  children: ReactNode;
  onChain:  (chain: Config[ 'chain' ]) => void;
}
