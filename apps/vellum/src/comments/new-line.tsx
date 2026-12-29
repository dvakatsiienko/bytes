import type { useWriteComment } from '@/comments/client.ts';
import type { NewPlace } from '@/comments/drafts.ts';
import { calledIn, lineName } from '@/comments/drafts.ts';
import { WordLine } from '@/comments/word-line';
import { spokenOf } from '@/keys';

/** the line a click with the comment pointer opens, beside what was clicked */
export const NewLine = (props: NewLineProps) => {
  const name = lineName(props.design, 'open', props.id);
  const called = calledIn(props.to);
  const save = () => props.write.saveTyped(name);

  return (
    <div className = 'slab arrive flex w-76 flex-col gap-1.5 rounded-2xl p-2'>
      <p
        className = 'truncate px-1.5 pt-1 text-xs text-muted-foreground'
        title = { called }>
        { called }
      </p>
      <WordLine
        isFocused
        about = {{ design: props.design, kind: 'open', to: props.to }}
        hint = { `${ spokenOf('save') } saves it, ${ spokenOf('newLine') } starts a new line` }
        label = { `comment on ${ called }` }
        name = { name }
        placeholder = 'your comment'
        onLeave = { () => {
          save();
          props.onClose();
        } }
        onSave = { save }
      />
    </div>
  );
};

interface NewLineProps {
  /** one line of its own, until it is a comment with a number */
  id:      string;
  design:  string;
  onClose: () => void;
  to:      NewPlace;
  write:   ReturnType<typeof useWriteComment>;
}
