import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { cn } from 'cn';
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CornerDownLeftIcon,
} from 'lucide-react';

import type { KeyGroup } from '@/keys';
import { LISTED, useKeys } from '@/keys';
import { dropFocus } from '@/nav';

/** every key of the page, on demand: `?` or its button shows them, either, Esc or a press elsewhere puts them away */
export const Keys = (props: { shows: 'asks' | 'blueprint' | 'comments' }) => {
  const [ isOpen, setIsOpen ] = useState(false);
  useKeys('keys', {
    does: {
      close:  () => setIsOpen(false),
      toggle: () => setIsOpen((is) => !is),
    },
    is: { isOpen },
  });

  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const handlePress = ({ target }: PointerEvent) => {
      if (!ref.current?.contains(target as Node)) setIsOpen(false);
    };
    // a press in a screen is heard by nobody here: the focus goes there
    const handleBlur = () => {
      if (document.activeElement instanceof HTMLIFrameElement) setIsOpen(false);
    };
    window.addEventListener('pointerdown', handlePress, true);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('pointerdown', handlePress, true);
      window.removeEventListener('blur', handleBlur);
    };
  }, [ isOpen ]);

  return (
    // on a drawing the list hangs from the whole head, which can be shorter than it
    <div
      ref = { ref }
      className = { cn(
        'ml-auto shrink-0',
        props.shows === 'blueprint' || 'relative',
      ) }>
      <Button
        aria-expanded = { isOpen }
        aria-label = 'keys'
        className = 'size-7 rounded-lg p-0'
        title = 'keys (?)'
        variant = 'ghost'
        // the press keeps no focus, so the next Enter goes to the open ask
        onClick = { (event) => {
          setIsOpen((is) => !is);
          dropFocus(event);
        } }>
        <Kbd>?</Kbd>
      </Button>
      { isOpen ? (
        <div
          data-keys
          className = { cn(
            'tile arrive absolute z-10 rounded-2xl px-5 py-4 text-sm',
            props.shows === 'blueprint'
              ? 'top-14 left-0 max-h-[calc(100dvh-5.5rem)] w-84 overflow-y-auto @3xl:w-172 @5xl:w-248 max-md:max-h-[calc(44dvh-5.5rem)]'
              : 'top-9 -right-19 max-h-[calc(100dvh-6rem)] w-84 overflow-y-auto max-md:max-h-[calc(72dvh-5rem)]',
          ) }>
          <div
            className = { cn(
              props.shows === 'blueprint' &&
                'gap-x-6 @3xl:columns-2 @5xl:columns-3',
            ) }>
            { LISTED[ props.shows ].map((group) => {
              return <Group key = { group.title } { ...group } />;
            }) }
          </div>
        </div>
      ) : null }
    </div>
  );
};

/** its keys stand in one column, whatever is pressed with them */
const Group = (props: KeyGroup) => {
  return (
    <section className = 'break-inside-avoid pb-3'>
      <h2 className = 'pb-1 font-semibold'>{ props.title }</h2>
      <dl>
        { props.rows.map(([ press, does ]) => {
          return (
            <div
              key = { press }
              className = 'grid h-7 grid-cols-[7.5rem_1fr] items-center whitespace-nowrap [@media(max-height:760px)]:h-6.5'>
              <dt className = 'flex gap-1'>
                { press.split(' ').map((cap) => {
                  return <Kbd key = { cap }>{ CAPS[ cap ] ?? cap }</Kbd>;
                }) }
              </dt>
              <dd className = 'text-muted-foreground'>{ does }</dd>
            </div>
          );
        }) }
      </dl>
    </section>
  );
};

/** the four arrows are one key here: which of them is his to choose */
const CAPS: Record<string, ReactNode> = {
  '⏎':    <CornerDownLeftIcon aria-label = 'enter' />,
  arrows: (
    <span className = 'flex gap-0.5'>
      <span className = 'sr-only'>arrow keys</span>
      <ArrowLeftIcon />
      <ArrowUpIcon />
      <ArrowDownIcon />
      <ArrowRightIcon />
    </span>
  ),
};
