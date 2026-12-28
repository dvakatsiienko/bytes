import { cn } from 'cn';

import type { Words } from './index.ts';
import { PictureCount } from '@/pictures';

/** other words of a line that an earlier build kept apart: his to read and to copy, and next in the line */
export const Beside = (props: BesideProps) => {
  if (!props.words) return null;
  const { pictures = [], text } = props.words;

  return (
    <p data-beside className = { cn('text-sm', props.className) }>
      <span className = 'text-muted-foreground'>
        also typed here, and next in this line:
      </span>{ ' ' }
      <span className = 'whitespace-pre-wrap select-text'>{ text }</span>
      { pictures.length > 0 ? <PictureCount count = { pictures.length } /> : null }
    </p>
  );
};

interface BesideProps {
  className?: string;
  words:      Words | undefined;
}
