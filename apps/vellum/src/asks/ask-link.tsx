import type { ReactNode } from 'react';
import { cn } from 'cn';

import { askPath } from '../../wire/index.ts';
import { dropFocus, handleLinkClick } from '@/nav';

/** a jump to an ask's spot; the open ask clicked again frames its screen again, after a pan */
export const AskLink = (props: AskLinkProps) => {
  return (
    <a
      aria-current = { props.isCurrent ? 'true' : undefined }
      draggable = { false }
      href = { askPath(props.design, props.ask) }
      className = { cn(
        'rounded-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        props.className,
      ) }
      // a pointer click lets go of the focus, so the next Enter answers the ask instead of following the link again
      onClick = { (event) => {
        handleLinkClick(event);
        dropFocus(event);
      } }>
      { props.children }
    </a>
  );
};

interface AskLinkProps {
  ask:       string;
  children:  ReactNode;
  className: string;
  isCurrent: boolean;
  design:    string;
}
