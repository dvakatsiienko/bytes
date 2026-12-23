import type { MouseEvent } from 'react';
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
      <Tooltip key = { index }>
        <TooltipTrigger
          delay = { 300 }
          render = {
            <a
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
        <TooltipContent className = 'wrap-anywhere' onMouseDown = { keepFocus }>
          { href }
        </TooltipContent>
      </Tooltip>
    );
  });
};

const keepFocus = (event: MouseEvent) => event.preventDefault();

/** where its last word begins, or the last letters of a long one */
const endOf = (words: string) =>
  Math.max(words.lastIndexOf(' ') + 1, words.length - 8, 0);
