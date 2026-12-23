import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { Textarea } from '@ui/kit/components/textarea';
import { cn } from 'cn';

import type { Draft } from '@/comments/drafts.ts';
import {
  addPicture,
  draftOf,
  isEmpty,
  takeOutPicture,
  typeLine,
  useDrafts,
} from '@/comments/drafts.ts';
import {
  AddedPictures,
  hasFiles,
  keepPicture,
  pastedFiles,
  useFilesOver,
} from '@/pictures';

/** a line for words and pictures on a comment: Enter or leaving it saves them, and so does anything that takes the line away */
export const WordLine = (props: WordLineProps) => {
  const { about, isFocused, name } = props;
  const { pictures = [], text = '' } = useDrafts()[ name ] ?? {};
  const lineRef = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const isOver = useFilesOver();
  /** how many files are on their way into the browser's store */
  const [ adding, setAdding ] = useState(0);
  const [ refusals, setRefusals ] = useState<readonly string[]>([]);
  /** he was done with the line while a picture was still on its way in */
  const [ isDone, setIsDone ] = useState<'entered' | 'left'>();
  const awayRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    // the view is still on its way there: the browser must not scroll to the line by itself
    if (isFocused) lineRef.current?.focus({ preventScroll: true });
  }, [ isFocused ]);

  // Back, a key or a link takes the line away with no blur, and so does a tab that is closed while the line waits for him; a reload under his hands leaves them in it
  const saveLast = useEffectEvent(props.onSave);
  useEffect(() => {
    const handleClose = () => {
      if (awayRef.current !== undefined) saveLast();
    };
    window.addEventListener('pagehide', handleClose);

    return () => {
      window.removeEventListener('pagehide', handleClose);
      clearTimeout(awayRef.current);
      saveLast();
    };
  }, []);

  const finish = useEffectEvent((how: 'entered' | 'left') => {
    const isSaid = !isEmpty(draftOf(name));
    props.onLeave();
    if (how === 'entered' && isSaid) props.onEnter?.();
  });
  useEffect(() => {
    if (!isDone || adding > 0) return;
    setIsDone(undefined);
    finish(isDone);
  }, [ adding, isDone ]);

  const add = async (files: readonly File[]) => {
    setRefusals([]);
    setAdding((count) => count + files.length);

    // one after another, so they stand in the order he had them
    for (const file of files) {
      await keepPicture(file).then(
        (picture) => addPicture(name, about, picture),
        (error: unknown) => {
          setRefusals((all) => [
            ...all,
            `${ file.name || 'that' } is not added: ${ (error as Error).message }`,
          ]);
          // done with it a moment ago, he would not see why
          setIsDone(undefined);
          if (document.activeElement === document.body)
            lineRef.current?.focus({ preventScroll: true });
        },
      );
      setAdding((count) => count - 1);
    }
  };

  return (
    <div
      className = 'flex flex-col gap-1.5'
      onBlur = { (event) => {
        // on to a picture of his own
        if (event.currentTarget.contains(event.relatedTarget)) return;
        // he went to another window, maybe for a picture: the line waits for him a while
        if (document.activeElement === event.target) {
          awayRef.current = setTimeout(() => setIsDone('left'), AWAY_MS);

          return;
        }
        setIsDone((before) => before ?? 'left');
      } }
      onDragOver = { (event) => {
        if (!hasFiles(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      } }
      onDrop = { (event) => {
        if (!hasFiles(event.dataTransfer)) return;
        event.preventDefault();
        lineRef.current?.focus({ preventScroll: true });
        add([ ...event.dataTransfer.files ]);
      } }
      onFocus = { () => {
        clearTimeout(awayRef.current);
        awayRef.current = undefined;
        setIsDone(undefined);
      } }>
      <Textarea
        ref = { lineRef }
        aria-describedby = { hintId }
        aria-label = { props.label }
        data-line = { name }
        placeholder = { props.placeholder }
        rows = { 1 }
        value = { text }
        className = { cn(
          'well min-h-11 resize-none rounded-xl px-3 py-3',
          isOver && 'outline-2 outline-offset-2 outline-ring outline-dashed',
        ) }
        onChange = { (event) => typeLine(name, about, event.target.value) }
        onKeyDown = { (event) => {
          if (event.key === 'Escape') event.currentTarget.blur();
          if (
            event.key !== 'Enter' ||
            event.shiftKey ||
            event.nativeEvent.isComposing
          )
            return;
          event.preventDefault();
          if (event.repeat) return;
          event.currentTarget.blur();
          setIsDone('entered');
        } }
        onPaste = { (event) => {
          const files = pastedFiles(event.clipboardData);
          if (files.length === 0) return;
          event.preventDefault();
          add(files);
        } }
      />
      <AddedPictures
        home = { about.job }
        names = { pictures }
        onTakeOut = { (picture) => {
          takeOutPicture(name, picture);
          lineRef.current?.focus({ preventScroll: true });
        } }
      />
      { refusals.length > 0 ? (
        <ul className = 'px-1.5 text-sm text-destructive' role = 'alert'>
          { refusals.map((refusal, index) => {
            return (
              // two files may have one name
              // oxlint-disable-next-line react/no-array-index-key
              <li key = { index } className = 'wrap-anywhere select-text'>
                { refusal }
              </li>
            );
          }) }
        </ul>
      ) : null }
      <p className = 'px-1.5 text-xs text-muted-foreground' id = { hintId }>
        { isOver
          ? 'drop your picture here'
          : adding > 0
            ? 'adding your picture'
            : `${ props.hint }. Drop or paste pictures here too` }
      </p>
    </div>
  );
};

/** time to find a picture in another window; then what he typed is saved as if he had left the line */
const AWAY_MS = 30_000;

interface WordLineProps {
  about:       Omit<Draft, 'key' | 'pictures' | 'text'>;
  /** what Enter does here */
  hint:        string;
  isFocused?:  boolean;
  label:       string;
  name:        string;
  /** Enter saved words: he is done here, and not on his way elsewhere */
  onEnter?:    () => void;
  /** he left the line; its words are saved then */
  onLeave:     () => void;
  /** the line is going away with words in it */
  onSave:      () => void;
  placeholder: string;
}
