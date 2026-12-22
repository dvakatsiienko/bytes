import type { Address } from '../../wire/index.ts';
import type { useWriteComment } from '@/comments/client.ts';
import { lineName } from '@/comments/drafts.ts';
import { spokenName } from '@/comments/spoken.ts';
import { WordLine } from '@/comments/word-line';

/** the line a click with the comment pointer opens, on the element itself */
export const NewLine = (props: NewLineProps) => {
  const name = lineName(props.job, 'open', props.id);
  const called = spokenName(props.address);
  const save = () => props.write.saveLine(name);

  return (
    <div className = 'slab arrive flex w-76 flex-col gap-1.5 rounded-2xl p-2'>
      <p
        className = 'truncate px-1.5 pt-1 text-xs text-muted-foreground'
        title = { called }>
        { called }
      </p>
      <WordLine
        isFocused
        hint = 'Enter saves it, Shift Enter starts a new line'
        label = { `comment on ${ called }` }
        name = { name }
        placeholder = 'your comment'
        about = {{
          job:  props.job,
          kind: 'open',
          to:   { address: props.address, board: props.board },
        }}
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
  address: Address;
  board:   string;
  /** one line of its own, until it is a comment with a number */
  id:      string;
  job:     string;
  onClose: () => void;
  write:   ReturnType<typeof useWriteComment>;
}
