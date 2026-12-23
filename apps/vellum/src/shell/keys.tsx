import { useEffect, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { cn } from 'cn';
import { CornerDownLeftIcon, MoveIcon } from 'lucide-react';

/** every key of the page, on demand: `?` or its button shows them, either or Esc puts them away */
export const Keys = (props: { shows: 'asks' | 'canvas' | 'comments' }) => {
  const [ isOpen, setIsOpen ] = useState(false);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
        // this press was for the keys, and for nothing under them
        event.stopImmediatePropagation();
      }
      if (
        event.key !== '?' ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.target instanceof HTMLTextAreaElement
      )
        return;
      setIsOpen((is) => !is);
    };
    window.addEventListener('keydown', handleKey, true);

    return () => window.removeEventListener('keydown', handleKey, true);
  }, [ isOpen ]);

  return (
    <div className = 'relative ml-auto shrink-0'>
      <Button
        aria-expanded = { isOpen }
        aria-label = 'keys'
        className = 'size-7 rounded-lg p-0'
        title = 'keys (?)'
        variant = 'ghost'
        // the press keeps no focus, so the next Enter goes to the open ask
        onClick = { (event) => {
          setIsOpen((is) => !is);
          if (event.detail > 0) event.currentTarget.blur();
        } }>
        <Kbd>?</Kbd>
      </Button>
      { isOpen ? (
        <dl
          className = { cn(
            'tile arrive absolute right-0 z-10 grid w-64 grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 rounded-2xl p-4 text-sm',
            props.shows === 'canvas' ? 'top-12' : 'top-9',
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
            </>
          ) : null }
          { props.shows === 'comments' ? (
            <>
              <dt>
                <Kbd>
                  <CornerDownLeftIcon />
                </Kbd>
              </dt>
              <dd>answer</dd>
              <dt>
                <Kbd>r</Kbd>
              </dt>
              <dd>resolve</dd>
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
        <Kbd>
          <MoveIcon />
        </Kbd>
      </dt>
      <dd>to the part beside</dd>
      <dt>
        <Kbd>
          <CornerDownLeftIcon />
        </Kbd>
      </dt>
      <dd>into a section, or wake a board</dd>
      <dt>
        <Kbd>esc</Kbd>
      </dt>
      <dd>let the board go, out of a section</dd>
      <dt>
        <Kbd>⇧</Kbd>{ ' ' }
        <Kbd>
          <MoveIcon />
        </Kbd>
      </dt>
      <dd>move the view</dd>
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
      <dt>
        <Kbd>r</Kbd>
      </dt>
      <dd>resolve the open one</dd>
    </>
  );
};
