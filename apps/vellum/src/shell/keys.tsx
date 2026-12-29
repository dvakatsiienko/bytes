import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';

import type { KeyGroup, KeyPage } from '@/keys';
import { Caps, hintOf, KeyCaps, listOf, useKeys } from '@/keys';
import { dropFocus } from '@/nav';

/** every key of the page, on demand: `?` or its button shows them, either, Esc or a press elsewhere puts them away */
export const Keys = (props: { shows: KeyPage }) => {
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
    // the list hangs from the whole head, which can be shorter than it
    <div ref = { ref } className = 'ml-auto shrink-0'>
      <Button
        aria-expanded = { isOpen }
        aria-label = 'keys'
        className = 'size-7 rounded-lg p-0'
        title = { `keys (${ hintOf('keys') })` }
        variant = 'ghost'
        // the press keeps no focus, so the next Enter goes to the open ask
        onClick = { (event) => {
          setIsOpen((is) => !is);
          dropFocus(event);
        } }>
        <KeyCaps of = 'keys' />
      </Button>
      { isOpen ? (
        <div
          data-keys
          className = { cn(
            'tile arrive absolute top-14 left-0 z-10 max-h-[calc(100dvh-5.5rem)] w-84 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl px-5 py-4 text-sm [@media(max-height:760px)]:py-3',
            props.shows === 'blueprint' && '@3xl:w-172 @5xl:w-248',
          ) }>
          <div
            className = { cn(
              props.shows === 'blueprint' &&
                'gap-x-6 @3xl:columns-2 @5xl:columns-3',
            ) }>
            { listOf(props.shows).map((group) => {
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
    <section className = 'break-inside-avoid pb-3 [@media(max-height:760px)]:pb-2.5'>
      <h2 className = 'pb-1 font-semibold'>{ props.title }</h2>
      <dl>
        { props.rows.map(([ press, does ]) => {
          return (
            <div
              key = { press }
              className = 'grid h-7 grid-cols-[7.5rem_1fr] items-center whitespace-nowrap [@media(max-height:760px)]:h-6.25'>
              <dt className = 'flex gap-1'>
                <Caps caps = { press.split(' ') } />
              </dt>
              <dd className = 'text-muted-foreground'>{ does }</dd>
            </div>
          );
        }) }
      </dl>
    </section>
  );
};
