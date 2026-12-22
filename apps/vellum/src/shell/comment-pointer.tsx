import { useEffect, useEffectEvent, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { MessageSquarePlusIcon } from 'lucide-react';

import type { Spot } from '@/board';
import { letterOf } from '@/nav';

/** the pointer that comments: on with `c` or its button, off with either or Esc, and it stays on for the next one */
export const useCommentPointer = () => {
  const [ isPointing, setIsPointing ] = useState(false);
  const [ spot, setSpot ] = useState<(Spot & { id: string }) | undefined>();
  const toggle = () => setIsPointing((is) => !is);

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLInputElement
    )
      return;
    if (letterOf(event) === 'c') toggle();
    if (event.key === 'Escape') setIsPointing(false);
  });
  useEffect(() => {
    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return {
    isPointing,
    /** the line is left; a newer one may be open already */
    leave: (id: string) => setSpot((now) => (now?.id === id ? undefined : now)),
    point: (next: Spot) => setSpot({ ...next, id: crypto.randomUUID() }),
    spot,
    toggle,
  };
};

export const CommentPointer = (props: {
  pointer: ReturnType<typeof useCommentPointer>;
}) => {
  const { isPointing, toggle } = props.pointer;

  return (
    <div className = 'absolute top-2 right-2 z-10 flex items-center gap-2 p-1'>
      { isPointing ? (
        <output className = 'rounded-lg border bg-background px-3 py-1.5 text-sm shadow-sm'>
          click what you mean; <Kbd>esc</Kbd> ends it
        </output>
      ) : null }
      <Button
        aria-pressed = { isPointing }
        className = 'shadow-sm'
        size = 'sm'
        variant = { isPointing ? 'default' : 'outline' }
        // the press keeps the focus where it was, and the line that is open is left by the click
        onClick = { (event) => {
          toggle();
          if (event.detail > 0) event.currentTarget.blur();
        } }>
        <MessageSquarePlusIcon aria-hidden /> comment <Kbd>c</Kbd>
      </Button>
    </div>
  );
};
