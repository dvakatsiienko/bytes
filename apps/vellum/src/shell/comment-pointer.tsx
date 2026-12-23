import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { cn } from 'cn';
import { MessageSquarePlusIcon } from 'lucide-react';

import { letterOf } from '@/nav';

/** the pointer that comments: on with `c` or its button, off with either or Esc, and it stays on for the next one; with nothing to point at it is off */
export const useCommentPointer = <Spot extends object>(canPoint = true) => {
  const [ isPointing, setIsPointing ] = useState(false);
  const [ spot, setSpot ] = useState<(Spot & { id: string }) | undefined>();
  if (!canPoint && (isPointing || spot)) {
    setIsPointing(false);
    setSpot(undefined);
  }
  const toggle = () => setIsPointing((is) => canPoint && !is);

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
    canPoint,
    isPointing,
    /** the line is left; a newer one may be open already */
    leave: (id: string) => setSpot((now) => (now?.id === id ? undefined : now)),
    point: (next: Spot) => setSpot({ ...next, id: crypto.randomUUID() }),
    spot,
    toggle,
  };
};

export const CommentPointer = (props: {
  children?:  ReactNode;
  className?: string;
  pointer: Pick<
    ReturnType<typeof useCommentPointer>,
    'canPoint' | 'isPointing' | 'toggle'
  >;
}) => {
  const { canPoint, isPointing, toggle } = props.pointer;

  return (
    <div
      data-over
      className = { cn(
        'absolute top-3 right-2 z-10 flex items-center gap-2 p-1',
        props.className,
      ) }>
      { isPointing ? (
        <output className = 'slab arrive rounded-xl px-3.5 py-2 text-sm'>
          click what you mean; <Kbd>esc</Kbd> ends it
        </output>
      ) : null }
      <Button
        aria-pressed = { isPointing }
        className = 'key h-9 rounded-xl px-3'
        disabled = { !canPoint }
        variant = 'ghost'
        // the press keeps the focus where it was, and the line that is open is left by the click
        onClick = { (event) => {
          toggle();
          if (event.detail > 0) event.currentTarget.blur();
        } }>
        <MessageSquarePlusIcon aria-hidden /> comment <Kbd>c</Kbd>
      </Button>
      { props.children }
    </div>
  );
};
