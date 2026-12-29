import type { ReactNode } from 'react';
import { cn } from 'cn';

import { askPath, designPath } from '../../wire/index.ts';
import { focusFolded } from '@/keys';
import { dropFocus, handleHeadClick, handleLinkClick } from '@/nav';

/** a jump to an ask's spot, again after a pan too; as the head of its row it folds the open one */
export const AskLink = (props: AskLinkProps) => {
  const folds = props.isRow === true && props.isCurrent;

  return (
    <a
      aria-current = { props.isCurrent ? 'true' : undefined }
      aria-expanded = { props.isRow ? props.isCurrent : undefined }
      data-row-link = { props.isRow }
      draggable = { false }
      href = { folds ? designPath(props.design) : askPath(props.design, props.ask) }
      className = { cn(
        'rounded-sm outline-none transition-colors',
        // the whole row shows it
        !props.isRow &&
          'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        props.className,
      ) }
      // a pointer click lets go of the focus, so the next Enter answers the ask instead of following the link again
      onClick = { (event) => {
        if (folds && event.detail === 0) focusFolded();
        if (props.isRow) handleHeadClick(event, folds);
        else handleLinkClick(event);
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
  isRow?:    boolean;
  design:    string;
}
