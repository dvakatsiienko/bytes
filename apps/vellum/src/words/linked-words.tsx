import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@ui/kit/components/tooltip';
import { ArrowUpRightIcon } from 'lucide-react';

import { linksIn } from '@/words/links.ts';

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
              className = 'cursor-pointer rounded-sm wrap-anywhere underline underline-offset-2 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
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
              // selected alone and copied it is the whole address; among other words it stays as he sees it
              onCopy = { (event) => {
                const selected = getSelection();
                if (
                  !event.currentTarget.contains(selected?.anchorNode ?? null) ||
                  !event.currentTarget.contains(selected?.focusNode ?? null)
                )
                  return;
                event.preventDefault();
                event.clipboardData.setData('text/plain', href);
              } }
              // the focus stays where it is, so half-typed words are not saved by it and the next Enter is no link's
              onMouseDown = { (event) => event.preventDefault() }>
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
        <TooltipContent className = 'wrap-anywhere'>{ href }</TooltipContent>
      </Tooltip>
    );
  });
};

/** where its last word begins, or the last letters of a long one */
const endOf = (words: string) =>
  Math.max(words.lastIndexOf(' ') + 1, words.length - 8, 0);
