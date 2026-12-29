import { cn } from 'cn';

/** a name with too little room loses its middle: names of one family begin alike, and end on what tells them apart */
export const MiddleCut = (props: {
  children:   string;
  className?: string | undefined;
  /** what is drawn of it where the whole has no room */
  short?:     string | undefined;
  /** what its hover says in place of the whole name */
  title?:     string | undefined;
}) => {
  const name = props.children;
  const text = props.short ?? name;
  // the short one has only its own words left, so it is cut at the end like any other
  const tail =
    props.short === undefined ? Math.min(TAIL, Math.floor(text.length / 2)) : 0;
  const at = text.length - tail;

  return (
    <span
      className = { cn('relative flex min-w-0', props.className) }
      title = { props.title ?? name }>
      { /* the whole name lies under the two pieces: it is the one that is selected, copied and read aloud */ }
      <span className = 'absolute inset-0 overflow-hidden whitespace-pre text-transparent selection:bg-foreground/20 selection:text-transparent'>
        { name }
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
