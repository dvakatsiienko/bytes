import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { Textarea } from '@ui/kit/components/textarea';
import { cn } from 'cn';

import {
  addPictures,
  forgetRefusals,
  isAdding,
  stayIn,
  useAdding,
} from '@/comments/adding.ts';
import type { Draft } from '@/comments/drafts.ts';
import {
  draftOf,
  holdLine,
  isEmpty,
  isTypedHere,
  takeOutPicture,
  typeLine,
  useDrafts,
  useIsKept,
} from '@/comments/drafts.ts';
import { NOT_KEPT } from '@/drafts';
import { onceLeft } from '@/nav';
import { AddedPictures, hasFiles, pastedFiles, useFilesOver } from '@/pictures';
import { backFromLink, isOffToLink } from '@/words';

/** a line for words and pictures on a comment: Enter or leaving it saves them, and so does anything that takes the line away */
export const WordLine = (props: WordLineProps) => {
  const { about, isFocused, name } = props;
  const { pictures = [], text = '' } = useDrafts()[ name ] ?? {};
  const isKept = useIsKept();
  const lineRef = useRef<HTMLTextAreaElement>(null);
  const ownId = useId();
  const hintId = props.hintId ?? ownId;
  const isOver = useFilesOver();
  const { count: adding } = useAdding(name);
  const [ away, setAway ] = useState(0);
  const waitForHim = () => {
    holdLine(name);
    setAway(Date.now());
  };
  useEffect(() => {
    // the view is still on its way there: the browser must not scroll to the line by itself
    if (isFocused) lineRef.current?.focus({ preventScroll: true });
  }, [ isFocused ]);

  // Back, a key or a link takes the line away with no blur, and so does a tab that is closed while the line waits for him; a reload under his hands leaves them in it
  const saveLast = useEffectEvent(props.onSave);
  const saveIfAway = useEffectEvent(() => {
    if (away > 0 && isTypedHere(name)) props.onSave();
  });
  useEffect(() => {
    const handleClose = () => saveIfAway();
    window.addEventListener('pagehide', handleClose);

    return () => {
      window.removeEventListener('pagehide', handleClose);
      saveLast();
    };
  }, []);

  /** he went to another window, maybe for a picture: the line waits for him a while, and is then saved as if he had left it */
  const leaveLate = useEffectEvent(props.onLeave);
  useEffect(() => {
    if (away === 0) return;
    const timer = setTimeout(() => {
      setAway(0);
      // he types on in another tab: the words are that one's to save
      if (isTypedHere(name)) leaveLate();
    }, AWAY_MS);

    return () => clearTimeout(timer);
  }, [ away, name ]);

  const add = (files: readonly File[]) => addPictures(name, about, files);

  return (
    <div
      className = 'flex flex-col gap-1.5'
      onBlur = { (event) => {
        // on to a picture of his own
        if (event.currentTarget.contains(event.relatedTarget)) return;
        // the field stays the page's own while another window is in front
        if (document.activeElement !== event.target) {
          backFromLink();
          onceLeft(event.target, props.onLeave);
        } else if (!isOffToLink()) waitForHim();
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
        // the other window may still be in front: his time starts anew
        if (document.hasFocus()) setAway(0);
        else waitForHim();
      } }
      onFocus = { () => {
        setAway(0);
        stayIn(name);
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
        onChange = { (event) => {
          forgetRefusals(name);
          stayIn(name, true);
          typeLine(name, about, event.target.value);
        } }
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
          const isSaid = !isEmpty(draftOf(name)) || isAdding(name);
          // his words go with what Enter does, in one save, so before the line is left
          if (props.onSubmit?.(event.metaKey || event.ctrlKey) === false)
            return;
          event.currentTarget.blur();
          if (isSaid) props.onEnter?.();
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
      <Refusals name = { name } />
      { !isKept && text !== '' ? (
        <p className = 'px-1.5 text-sm text-destructive' role = 'alert'>
          { NOT_KEPT }
        </p>
      ) : null }
      <p
        id = { hintId }
        className = { cn(
          'px-1.5 text-xs text-muted-foreground',
          // under a comment of the list the keys are known, and it is read aloud alone
          props.isHintQuiet && !isOver && adding === 0 && 'sr-only',
        ) }>
        { isOver
          ? 'drop your picture here'
          : adding > 0
            ? 'adding your picture'
            : `${ props.hint }. Drop or paste pictures here too` }
      </p>
    </div>
  );
};

/** what was not added to a line, and why */
export const Refusals = (props: { name: string }) => {
  const { refusals } = useAdding(props.name);
  if (refusals.length === 0) return null;

  return (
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
  );
};

/** time to find a picture in another window */
const AWAY_MS = 30_000;

interface WordLineProps {
  about:        Omit<Draft, 'key' | 'pictures' | 'text'>;
  /** what Enter does here */
  hint:         string;
  /** so that something else may be described by the hint too */
  hintId?:      string;
  /** seen only while a picture is on its way in */
  isHintQuiet?: boolean;
  isFocused?:   boolean;
  label:        string;
  name:         string;
  /** Enter saved words: he is done here, and not on his way elsewhere */
  onEnter?:     () => void;
  /** he left the line; its words are saved then */
  onLeave:      () => void;
  /** the line is going away with words in it */
  onSave:       () => void;
  /** Enter does more than save; false when it did not count, and then he stays in the line */
  onSubmit?:    ((withCommand: boolean) => boolean) | undefined;
  placeholder:  string;
}
