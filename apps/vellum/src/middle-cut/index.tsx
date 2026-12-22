import { cn } from 'cn';

/** a name with too little room loses its middle: names of one family begin alike, and end on what tells them apart */
export const MiddleCut = (props: { children: string; className?: string }) => {
  const text = props.children;
  const at = text.length - Math.min(TAIL, Math.floor(text.length / 2));

  return (
    <span className = { cn('flex min-w-0', props.className) } title = { text }>
      <span className = 'truncate whitespace-pre'>{ text.slice(0, at) }</span>
      <span className = 'shrink-0 whitespace-pre'>{ text.slice(at) }</span>
    </span>
  );
};
/** letters of the end that always stand */
const TAIL = 8;
