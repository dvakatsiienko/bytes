import { cn } from 'cn';
import { ChevronDownIcon } from 'lucide-react';

/** a row of the panel's list, for the arrow keys: while its link has the focus the whole row shows it */
export const ROW =
  'group/row mx-2 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring has-[>[data-row-link]:focus-visible]:ring-2 has-[>[data-row-link]:focus-visible]:ring-ring has-[>div>[data-row-link]:focus-visible]:ring-2 has-[>div>[data-row-link]:focus-visible]:ring-ring';

/** the head of an open row: a click on it folds the row */
export const FOLDING =
  'group/head cursor-pointer transition-colors hover:bg-foreground/6';

/** which way a click on the head takes the row */
export const FoldMark = (props: {
  className?: string | undefined;
  isOpen:     boolean;
}) => {
  return (
    <ChevronDownIcon
      aria-hidden
      className = { cn(
        'size-4 shrink-0 text-muted-foreground transition-[opacity,color]',
        props.isOpen
          ? 'rotate-180 group-hover/head:text-foreground'
          : 'opacity-0 group-has-[[data-row-link]:focus-visible]/row:opacity-100 group-hover/row:opacity-100',
        props.className,
      ) }
    />
  );
};
