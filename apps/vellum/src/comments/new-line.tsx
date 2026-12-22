import type { Address } from '../../wire/index.ts';
import type { useWriteComment } from '@/comments/client.ts';
import { lineName } from '@/comments/drafts.ts';
import { WordLine } from '@/comments/word-line';

/** the line a click with the comment pointer opens, on the element itself */
export const NewLine = (props: NewLineProps) => {
  const name = lineName(props.job, 'open', props.id);
  const save = () => props.write.saveLine(name);

  return (
    <div className = 'flex w-72 flex-col gap-1.5 rounded-lg border bg-background p-2 shadow-sm'>
      <p
        className = 'truncate px-0.5 text-xs text-muted-foreground'
        title = { props.address.name }>
        { props.address.name }
      </p>
      <WordLine
        isFocused
        label = { `comment on ${ props.address.name }` }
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
