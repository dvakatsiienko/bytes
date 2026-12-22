import { Button } from '@ui/kit/components/button';
import { Textarea } from '@ui/kit/components/textarea';

import type { AskView } from '../../wire/index.ts';
import { isLocked } from '@/asks/ask-order.ts';
import type { Draft } from '@/asks/drafts.ts';
import { dropDraft } from '@/asks/drafts.ts';

/**
 * The line under an ask: Enter answers with the note, leaving it only saves the
 * note. On a locked ask the words typed so far stay, as text.
 */
export const NoteLine = (props: NoteLineProps) => {
  const hasNotes = (props.ask.answer?.notes.length ?? 0) > 0;
  if (isLocked(props.ask))
    return props.line ? (
      <p className = 'text-sm'>
        <span className = 'text-muted-foreground'>
          your words, kept and not saved:
        </span>{ ' ' }
        <span className = 'whitespace-pre-wrap select-text'>{ props.line }</span>
      </p>
    ) : null;

  return (
    <>
      <form
        onSubmit = { (event) => {
          event.preventDefault();
          props.onNote(true);
        } }>
        <Textarea
          aria-label = { `add a note to ${ props.ask.id }` }
          className = 'min-h-9 resize-none'
          // read-only, never disabled: the focus stays, so the next digit is typed and picks nothing
          readOnly = { props.isSaving }
          rows = { 1 }
          value = { props.line }
          placeholder = {
            props.ask.options.length > 0
              ? 'add a note — Enter answers with it'
              : 'your answer — Enter to give it'
          }
          onBlur = { () => props.onNote(false) }
          onChange = { (event) => props.onType(event.target.value) }
          onKeyDown = { (event) => {
            if (event.key === 'Escape') event.currentTarget.blur();
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (!event.repeat) event.currentTarget.form?.requestSubmit();
            }
          } }
        />
      </form>
      { props.error ? (
        <p className = 'text-sm text-destructive' role = 'alert'>
          not saved: { props.error }
          { props.line
            ? ' — your words stay in the line, Enter tries again'
            : null }
        </p>
      ) : null }
      { props.ask.state === 'open' && hasNotes && !props.line ? (
        <p className = 'text-sm text-muted-foreground'>
          saved, and the ask is still open — Enter in the line makes your note
          the answer
        </p>
      ) : null }
    </>
  );
};

/** words typed for a question the designer took away: his to copy, and only he throws them away */
export const LeftDrafts = (props: { drafts: [string, Draft][] }) => {
  if (props.drafts.length === 0) return null;
  const draftListJSX = props.drafts.map(([ key, draft ]) => {
    return (
      <li key = { key } className = 'flex flex-col gap-1 text-sm'>
        <p className = 'text-muted-foreground select-text'>{ draft.question }</p>
        <p className = 'whitespace-pre-wrap select-text'>{ draft.text }</p>
        <Button
          className = '-ml-2.5 self-start'
          size = 'sm'
          variant = 'ghost'
          onClick = { () => dropDraft(key) }>
          throw away
        </Button>
      </li>
    );
  });

  return (
    <section
      aria-label = 'notes without a question'
      className = 'mx-5 my-3 flex flex-col gap-2 rounded-md border border-dashed px-3 py-2'>
      <h2 className = 'text-sm font-medium'>
        not sent: the question is gone from this round
      </h2>
      <ul className = 'flex flex-col gap-3'>{ draftListJSX }</ul>
    </section>
  );
};

interface NoteLineProps {
  ask:      AskView;
  /** why the last save of this ask failed */
  error:    string | undefined;
  isSaving: boolean;
  /** the words typed and not saved yet */
  line:     string;
  onNote:   (isAnswer: boolean) => void;
  onType:   (text: string) => void;
}
