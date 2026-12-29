/**
 * The line where he types stays at the foot of a long list, over what scrolls there. A decision that opens, or got a note, comes to rest with its last
 * note above that line, or, with no note, at its question and with no choice cut by the line: half under it, a press meant for it would land there.
 */
export const restOverLine = (decision: HTMLElement) => {
  const list = decision.closest('.decision-list');
  const line = decision.querySelector('.note-bar');
  // in a low list the line scrolls with the rest and covers nothing
  if (!(list && line) || getComputedStyle(line).position !== 'sticky') return;
  const note = decision.querySelector('[aria-label=notes] > :last-child');
  const isAtEnd = bottomOf(decision) <= bottomOf(list);
  if (!note && isAtEnd && topOf(decision) < topOf(list))
    // not `scrollIntoView`: at a decision's start it scrolls the whole panel along
    list.scrollBy({
      top: topOf(decision) - topOf(list) - airOver(decision, list),
    });
  const above =
    note ??
    [ ...decision.querySelectorAll('ol .key') ].find(
      (choice) => topOf(choice) < topOf(line) && bottomOf(choice) > topOf(line),
    );
  if (above && bottomOf(above) > topOf(line))
    list.scrollBy({ top: bottomOf(above) - topOf(line) });
};

/** what the list keeps free over a row it shows, the bar of the settled ones with it */
const airOver = (decision: Element, list: Element) =>
  Number.parseFloat(getComputedStyle(list).scrollPaddingTop) +
  Number.parseFloat(getComputedStyle(decision).scrollMarginTop);
const topOf = (one: Element) => one.getBoundingClientRect().top;
const bottomOf = (one: Element) => one.getBoundingClientRect().bottom;
