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

import { TOOLS, useKeys } from '@/keys';
import { dropFocus } from '@/nav';

/** every key of the page, on demand: `?` or its button shows them, either, Esc or a press elsewhere puts them away */
export const Keys = (props: { shows: 'asks' | 'canvas' | 'comments' }) => {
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
    // a press in a board is heard by nobody here: the focus goes there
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
        props.shows === 'canvas' || 'relative',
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
        <dl
          className = { cn(
            'tile arrive absolute z-10 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 rounded-2xl p-4 text-sm',
            props.shows === 'canvas'
              ? 'top-14 left-0 max-h-[calc(100dvh-5.5rem)] w-80 overflow-y-auto max-md:max-h-[calc(44dvh-5.5rem)] [@media(max-height:1070px)]:gap-y-1 [@media(max-height:1070px)]:py-2.5 md:[@media(max-height:1070px)]:w-160 lg:[@media(max-height:740px)]:w-240 lg:[@media(max-height:740px)]:grid-cols-[auto_1fr_auto_1fr]'
              : 'top-9 right-0 w-64',
          ) }>
          { props.shows === 'canvas' ? <CanvasKeys /> : null }
          { props.shows === 'asks' ? (
            <>
              <dt>
                <Kbd>1</Kbd>–<Kbd>9</Kbd>
              </dt>
              <dd>
                pick, <Kbd>0</Kbd> you decide
              </dd>
              <dt>
                <Kbd>
                  <CornerDownLeftIcon />
                </Kbd>
              </dt>
              <dd>tick</dd>
              <dt>
                <Kbd>⌘</Kbd>{ ' ' }
                <Kbd>
                  <CornerDownLeftIcon />
                </Kbd>
              </dt>
              <dd>send now, or hold the tick</dd>
              <dt>
                <Kbd>s</Kbd>
              </dt>
              <dd>show or hide the settled asks</dd>
            </>
          ) : null }
          { props.shows === 'comments' ? (
            <>
              <dt>
                <Kbd>
                  <CornerDownLeftIcon />
                </Kbd>
              </dt>
              <dd>answer; on a question, tick</dd>
              <dt>
                <Kbd>a</Kbd>
              </dt>
              <dd>replay: ask for another proposal</dd>
              <dt>
                <Kbd>⌘</Kbd>{ ' ' }
                <Kbd>
                  <CornerDownLeftIcon />
                </Kbd>
              </dt>
              <dd>tick and send now, or hold the tick</dd>
              <dt>
                <Kbd>r</Kbd>
              </dt>
              <dd>settle your own, resolve an agent’s</dd>
            </>
          ) : null }
          { props.shows === 'canvas' ? null : (
            <>
              <dt>
                <Kbd>j</Kbd> <Kbd>k</Kbd>
              </dt>
              <dd>next, previous</dd>
              <dt>
                <Kbd>c</Kbd>
              </dt>
              <dd>comment</dd>
              <dt>
                <Kbd>p</Kbd>
              </dt>
              <dd>hide or show the panel</dd>
              <dt>
                <Kbd>esc</Kbd>
              </dt>
              <dd>back to panning</dd>
            </>
          ) }
        </dl>
      ) : null }
    </div>
  );
};

const CanvasKeys = () => {
  return (
    <>
      <dt>
        <Kbd>tab</Kbd>
      </dt>
      <dd>into the drawing, then past it</dd>
      <dt>
        <ArrowKeys />
      </dt>
      <dd>pick the next part that way</dd>
      <dt>
        <Kbd>enter</Kbd>
      </dt>
      <dd>
        write in the picked part; go inside a picked section, start a design
        board
      </dd>
      <dt>
        <Kbd>v</Kbd> <Kbd>h</Kbd>
      </dt>
      <dd>select, or the hand: a drag moves the view and no part</dd>
      <dt className = 'flex items-center gap-1'>
        { TOOLS.map(([ name, letter ]) => {
          return <Kbd key = { name }>{ letter }</Kbd>;
        }) }
      </dt>
      <dd>
        draw; <Kbd>enter</Kbd> puts the shape in the middle
      </dd>
      <dt>
        <Kbd>esc</Kbd>
      </dt>
      <dd>come back out, or put the comments away</dd>
      <dt>
        <Kbd>x</Kbd>
      </dt>
      <dd>
        close the part you opened, <Kbd>shift</Kbd> <Kbd>x</Kbd> closes them all
      </dd>
      <dt className = 'flex items-center gap-1.5'>
        <Kbd>shift</Kbd> <ArrowKeys />
      </dt>
      <dd>move the view that way</dd>
      <dt className = 'flex items-center gap-1.5'>
        <Kbd>⌥</Kbd> <ArrowKeys />
      </dt>
      <dd>
        move the picked part, hold it to go faster; with the mouse, drag it
      </dd>
      <dt className = 'flex items-center gap-1.5'>
        <Kbd>⌥</Kbd> <Kbd>shift</Kbd> <ArrowKeys />
      </dt>
      <dd>
        make it larger or smaller, hold it to go faster; with the mouse, drag
        one of its eight handles, with <Kbd>shift</Kbd> it keeps its shape
      </dd>
      <dt>
        <Kbd>tab</Kbd>
      </dt>
      <dd>
        from the picked part onto its arrow, where the arrow keys go to the next
        one; again onto its start, then its end: they put that on another part,
        with <Kbd>⌥</Kbd> along this one, with <Kbd>⌥</Kbd> <Kbd>shift</Kbd> on
        its middles; <Kbd>enter</Kbd> keeps it, <Kbd>⌥</Kbd> <Kbd>⌫</Kbd> lets
        vellum pick
      </dd>
      <dt>
        <Kbd>.</Kbd>
      </dt>
      <dd>
        the picked part’s colour, letters, look and kind; <Kbd>enter</Kbd> takes
        one, <Kbd>esc</Kbd> is back on it
      </dd>
      <dt>
        <Kbd>⌫</Kbd>
      </dt>
      <dd>delete the picked part</dd>
      <dt>
        <Kbd>⌘</Kbd> <Kbd>z</Kbd>
      </dt>
      <dd>
        take back your last change, with <Kbd>shift</Kbd> do it again
      </dd>
      <dt>
        <Kbd>+</Kbd> <Kbd>-</Kbd>
      </dt>
      <dd>zoom</dd>
      <dt>
        <Kbd>f</Kbd>
      </dt>
      <dd>the whole drawing</dd>
      <dt>
        <Kbd>c</Kbd>
      </dt>
      <dd>comment on what you click</dd>
      <dt>
        <Kbd>p</Kbd>
      </dt>
      <dd>the comments, or hide them</dd>
      <dt>
        <Kbd>j</Kbd> <Kbd>k</Kbd>
      </dt>
      <dd>next, previous comment</dd>
      <dt className = 'flex items-center gap-1.5'>
        <Kbd>enter</Kbd> <Kbd>shift</Kbd> <Kbd>a</Kbd>
      </dt>
      <dd>on an open question: tick it, or ask for another proposal</dd>
      <dt className = 'flex items-center gap-1.5'>
        <Kbd>shift</Kbd> <Kbd>r</Kbd>
      </dt>
      <dd>settle your own comment, resolve an agent’s</dd>
    </>
  );
};

/** as they lie on the keyboard: one four-way cross reads as «move the mouse» */
const ArrowKeys = () => {
  return (
    <span className = 'inline-grid grid-cols-3 gap-0.5 *:h-4 *:min-w-4 *:px-0'>
      <span className = 'sr-only'>arrow keys</span>
      <Kbd className = 'col-start-2'>
        <ArrowUpIcon />
      </Kbd>
      <Kbd className = 'col-start-1'>
        <ArrowLeftIcon />
      </Kbd>
      <Kbd>
        <ArrowDownIcon />
      </Kbd>
      <Kbd>
        <ArrowRightIcon />
      </Kbd>
    </span>
  );
};
