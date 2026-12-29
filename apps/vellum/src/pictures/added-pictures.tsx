import type { MouseEvent } from 'react';
import { useEffect, useState } from 'react';
import { ImageIcon, XIcon } from 'lucide-react';

import { addedPicture } from '../../wire/index.ts';
import { isPlain } from '@/nav';
import { keptPicture } from '@/pictures/kept.ts';
import type { Shown } from '@/pictures/large-picture';
import { LargePicture } from '@/pictures/large-picture';

/** the pictures of a line, a press or something said, small, in the order he added them */
export const AddedPictures = (props: AddedPicturesProps) => {
  const [ shown, setShown ] = useState<Shown>();
  if (props.names.length === 0) return null;
  const { onTakeOut } = props;
  const pictureListJSX = props.names.map((name, index) => {
    const called = `picture ${ index + 1 }`;

    return (
      <li key = { name } className = 'relative' data-picture = { name }>
        { props.isSaved ? (
          <a
            className = 'block rounded-lg outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring'
            draggable = { false }
            href = { addedPicture(props.home, name) }
            rel = 'noreferrer'
            target = '_blank'
            title = { `open ${ called }` }
            // with ⌘ it is a tab of its own, as any link
            onClick = { (event) => {
              if (!isPlain(event)) return;
              event.preventDefault();
              setShown({
                called,
                isByKey: event.detail === 0,
                src:     event.currentTarget.href,
              });
            } }>
            <img
              alt = { called }
              className = { SMALL }
              draggable = { false }
              loading = 'lazy'
              src = { addedPicture(props.home, name) }
            />
          </a>
        ) : (
          <Waiting called = { called } home = { props.home } name = { name } />
        ) }
        { onTakeOut ? (
          <button
            aria-label = { `take out ${ called }` }
            className = 'sheet absolute -top-1.5 -right-1.5 grid size-6 cursor-pointer place-items-center rounded-full bg-card text-muted-foreground outline-none after:absolute after:-inset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring'
            title = { `take out ${ called }` }
            type = 'button'
            onClick = { () => onTakeOut(name) }
            // the focus stays in the line, so its words are not saved by this
            onMouseDown = { keepFocus }>
            <XIcon aria-hidden className = 'size-3.5' />
          </button>
        ) : null }
      </li>
    );
  });

  return (
    <>
      <ul className = 'flex flex-wrap gap-2.5 pt-1.5'>{ pictureListJSX }</ul>
      { shown ? (
        <LargePicture shown = { shown } onClose = { () => setShown(undefined) } />
      ) : null }
    </>
  );
};

/** where there is no room to show them: that they are there */
export const PictureCount = (props: { count: number }) => {
  return (
    <span className = 'inline-flex items-center gap-1 align-bottom'>
      <ImageIcon aria-hidden className = 'size-3.5' />
      { props.count === 1 ? '1 picture' : `${ props.count } pictures` }
    </span>
  );
};

/** not on the server yet, or there from an earlier save */
const Waiting = (props: { called: string; home: string; name: string }) => {
  const { called, home, name } = props;
  const [ src, setSrc ] = useState<string>();
  useEffect(() => {
    let isOver = false;
    let made: string | undefined;
    keptPicture(name)
      .catch(() => undefined)
      .then((picture) => {
        if (isOver) return;
        made = picture && URL.createObjectURL(picture);
        setSrc(made ?? addedPicture(home, name));
      });

    return () => {
      isOver = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [ home, name ]);

  return src ? (
    <img alt = { called } className = { SMALL } draggable = { false } src = { src } />
  ) : (
    <span aria-hidden className = { SMALL } />
  );
};

const SMALL =
  'block h-16 w-20 rounded-lg border bg-background object-cover text-xs text-muted-foreground';

const keepFocus = (event: MouseEvent) => event.preventDefault();

interface AddedPicturesProps {
  /** the design, or the home of a blueprint */
  home:       string;
  /** the server has them: each opens in full */
  isSaved?:   boolean;
  names:      readonly string[];
  onTakeOut?: (name: string) => void;
}
