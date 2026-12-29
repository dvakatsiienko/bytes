import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';
import {
  MessageSquareOffIcon,
  MessageSquarePlusIcon,
  MessagesSquareIcon,
} from 'lucide-react';

import { hintOf, KeyCaps, useKeys } from '@/keys';
import { dropFocus } from '@/nav';
import { createRemembered } from '@/remembered';

/** the pointer that comments: on with `c` or its button, off with either or Esc, and it stays on for the next one; with nothing to point at it is off */
export const useCommentPointer = <Spot extends object>(canPoint = true) => {
  const [ isPointing, setIsPointing ] = useState(false);
  const [ spot, setSpot ] = useState<(Spot & { id: string }) | undefined>();
  if (!canPoint && (isPointing || spot)) {
    setIsPointing(false);
    setSpot(undefined);
  }
  const toggle = () => {
    // his new one is to have its number
    if (canPoint && !isPointing) numbers.remember('all', '');
    setIsPointing((is) => canPoint && !is);
  };

  useKeys('pointer', {
    does: { end: () => setIsPointing(false), toggle },
    is:   { isOn: isPointing },
  });

  return {
    canPoint,
    end:   () => setIsPointing(false),
    isPointing,
    /** the line is left; a newer one may be open already */
    leave: (id: string) => setSpot((now) => (now?.id === id ? undefined : now)),
    point: (next: Spot) => setSpot({ ...next, id: crypto.randomUUID() }),
    spot,
    toggle,
  };
};

/** the numbers of the comments on the screens and drawings, on till he turns them off with `n` or their button; it holds for every design and drawing in this browser */
export const useNumbers = (count: number) => {
  const isOn = numbers.useText('all') !== OFF;
  const canTurn = count > 0;
  const toggle = () => {
    if (canTurn) numbers.remember('all', isOn ? OFF : '');
  };
  useKeys('numbers', { does: { toggle }, is: { isThere: true } });

  return {
    canTurn,
    isOn,
    says: `${ isOn ? 'hide' : 'show' } all comments`,
    toggle,
  };
};
const numbers = createRemembered('vellum-numbers');
const OFF = 'off';

/** the numbers are on: told from off by its ground, its rim and its sign */
export const TURNED_ON =
  'data-on:not-disabled:bg-foreground/20 data-on:not-disabled:ring-2 data-on:not-disabled:ring-foreground/70 data-on:not-disabled:ring-inset';

export const CommentPointer = (props: {
  all:            ReturnType<typeof useNumbers>;
  children?:      ReactNode;
  className?:     string;
  /** for its button, which may stand elsewhere too */
  classOfButton?: string;
  pointer: Pick<
    ReturnType<typeof useCommentPointer>,
    'canPoint' | 'isPointing' | 'toggle'
  >;
}) => {
  const { all } = props;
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
          click what you mean
        </output>
      ) : null }
      <Button
        aria-pressed = { isPointing }
        className = { cn('key h-9 rounded-xl px-3', props.classOfButton) }
        disabled = { !canPoint }
        variant = 'ghost'
        // the press keeps the focus where it was, and the line that is open is left by the click
        onClick = { (event) => {
          toggle();
          dropFocus(event);
        } }>
        <MessageSquarePlusIcon aria-hidden /> comment <KeyCaps of = 'comment' />
      </Button>
      <Button
        aria-label = { all.says }
        data-on = { all.isOn ? '' : undefined }
        disabled = { !all.canTurn }
        title = { `${ all.says } (${ hintOf('allComments') })` }
        variant = 'ghost'
        className = { cn(
          'key size-9 rounded-xl p-0',
          TURNED_ON,
          props.classOfButton,
        ) }
        onClick = { (event) => {
          all.toggle();
          dropFocus(event);
        } }>
        { all.isOn ? (
          <MessagesSquareIcon aria-hidden />
        ) : (
          <MessageSquareOffIcon aria-hidden />
        ) }
      </Button>
      { props.children }
    </div>
  );
};
