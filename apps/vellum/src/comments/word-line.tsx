import { useEffect, useEffectEvent, useRef } from 'react';
import { Textarea } from '@ui/kit/components/textarea';

import type { Draft } from '@/comments/drafts.ts';
import { typeLine, useDrafts } from '@/comments/drafts.ts';

/** a line for words on a comment: Enter or leaving it saves them, and so does anything that takes the line away */
export const WordLine = (props: WordLineProps) => {
  const text = useDrafts()[ props.name ]?.text ?? '';
  const lineRef = useRef<HTMLTextAreaElement>(null);
  const { isFocused } = props;
  useEffect(() => {
    // the view is still on its way there: the browser must not scroll to the line by itself
    if (isFocused) lineRef.current?.focus({ preventScroll: true });
  }, [ isFocused ]);

  // Back, a key or a link takes the line away with no blur
  const saveLast = useEffectEvent(props.onSave);
  useEffect(() => () => saveLast(), []);

  return (
    <Textarea
      ref = { lineRef }
      aria-label = { props.label }
      className = 'well min-h-11 min-w-0 flex-1 resize-none rounded-xl px-3 py-3'
      data-line = { props.name }
      placeholder = { props.placeholder }
      rows = { 1 }
      value = { text }
      onBlur = { props.onLeave }
      onChange = { (event) =>
        typeLine(props.name, props.about, event.target.value)
      }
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
        const hasWords = event.currentTarget.value.trim() !== '';
        event.currentTarget.blur();
        if (hasWords) props.onEnter?.();
      } }
    />
  );
};

interface WordLineProps {
  about:       Omit<Draft, 'key' | 'text'>;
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
