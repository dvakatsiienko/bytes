import { cn } from 'cn';

/** a name with too little room loses its middle: names of one family begin alike, and end on what tells them apart */
export const MiddleCut = (props: { children: string; className?: string }) => {
  const text = props.children;
  const at = text.length - Math.min(TAIL, Math.floor(text.length / 2));

  return (
    <span className = { cn('relative flex min-w-0', props.className) } title = { text }>
      { /* the whole name lies under the two pieces: it is the one that is selected, copied and read aloud */ }
      <span className = 'absolute inset-0 overflow-hidden whitespace-pre text-transparent selection:bg-foreground/20 selection:text-transparent'>
        { text }
      </span>
      <span
        aria-hidden
        className = 'pointer-events-none z-1 truncate whitespace-pre select-none'>
        { text.slice(0, at) }
      </span>
      <span
        aria-hidden
        className = 'pointer-events-none z-1 shrink-0 whitespace-pre select-none'>
        { text.slice(at) }
      </span>
    </span>
  );
};
/** letters of the end that always stand */
const TAIL = 8;
