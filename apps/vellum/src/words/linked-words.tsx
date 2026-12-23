import type { MouseEvent } from 'react';
import { useRef, useState } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@ui/kit/components/tooltip';
import { ArrowUpRightIcon } from 'lucide-react';

import { linksIn } from '@/words/links.ts';
import { pressLink } from '@/words/press-link.ts';

/** words of an agent or of his: a web address in them is a link to a new tab, and it answers nothing */
export const LinkedWords = (props: { children: string }) => {
  return linksIn(props.children).map(({ href, words }, index) => {
    if (href === undefined) return words;

    return (
      // the words are drawn whole each time they change
      // oxlint-disable-next-line react/no-array-index-key
      <WebLink key = { index } href = { href } words = { words } />
    );
  });
};

const WebLink = (props: { href: string; words: string }) => {
  const { href, words } = props;
  const linkRef = useRef<HTMLAnchorElement>(null);
  /** how far it lies from the edge of the list, when there is room for the hint beside the list */
  const [ inset, setInset ] = useState<number>();

  return (
    <Tooltip
      onOpenChange = { (isOpen) => {
        const link = linkRef.current;
        const edge = link?.closest('aside')?.getBoundingClientRect().left ?? 0;
        if (link && isOpen)
          setInset(
            edge < HINT_PX
              ? undefined
              : link.getBoundingClientRect().left - edge,
          );
      } }>
      <TooltipTrigger
        delay = { 300 }
        render = {
          <a
            ref = { linkRef }
            data-link
            className = 'cursor-pointer rounded-sm wrap-anywhere underline underline-offset-2 outline-none [unicode-bidi:isolate] hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
            // a mark before it that turns the reading way round must not redraw where it leads
            dir = 'ltr'
            draggable = { false }
            href = { href }
            rel = 'noopener noreferrer'
            target = '_blank'
            // a row cut at three lines moved to show it: back to its start
            onBlur = { ({ currentTarget }) => {
              currentTarget
                .closest('[data-folded]')
                ?.scrollTo({ behavior: 'instant', top: 0 });
            } }
            // the focus stays where it is, so half-typed words are not saved by it and the next Enter is no link's
            onMouseDown = { keepFocus }
            onPointerDown = { pressLink }>
            { words.slice(0, endOf(words)) }
            { /* the arrow never stands alone on a line */ }
            <span className = 'whitespace-nowrap'>
              { words.slice(endOf(words)) }
              { /* a picture and no hidden words: those would be selected with the rest, and read aloud */ }
              <ArrowUpRightIcon
                aria-label = 'opens a new tab'
                className = 'mb-0.5 inline size-[0.85em]'
              />
            </span>
          </a>
        }
      />
      <TooltipContent
        className = 'wrap-anywhere'
        // over the words it would hide the line before
        side = { inset === undefined ? 'top' : 'left' }
        sideOffset = { 4 + (inset ?? 0) }
        onMouseDown = { keepFocus }>
        { href }
      </TooltipContent>
    </Tooltip>
  );
};

/** the widest hint, and some air */
const HINT_PX = 340;

const keepFocus = (event: MouseEvent) => event.preventDefault();

/** where its last word begins, or the last letters of a long one */
const endOf = (words: string) =>
  Math.max(words.lastIndexOf(' ') + 1, words.length - 8, 0);
