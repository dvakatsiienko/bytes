import type { ReactNode } from 'react';
import { Button } from '@ui/kit/components/button';

import { isBlueprintHome } from '../../wire/index.ts';
import { dropPartDraft, restorePartDraft, usePartDrafts } from '@/blueprint';
import {
  calledIn,
  dropDraft,
  isEmpty,
  restoreDraft,
  useLineDrafts,
} from '@/comments';
import { isPressed } from '@/outbox';
import { AddedPictures } from '@/pictures';
import { offerUndo } from '@/undo';
import { LinkedWords, plainWords } from '@/words';

/** what he typed in a drawing that has another name by now, or is gone: no page of it is left to show his words */
export const LeftBehind = (props: { listed: ReadonlySet<string> }) => {
  const lines = useLineDrafts();
  const parts = usePartDrafts();
  const isGone = (home: string) =>
    isBlueprintHome(home) && !props.listed.has(home);
  const left: Left[] = [
    ...Object.entries(lines).flatMap(([ name, draft ]) =>
      isGone(draft.design) && !isEmpty(draft) && !isPressed(draft.key)
        ? [
            {
              ...draft,
              called: calledIn(draft.to),
              home:   draft.design,
              more:   (
                <AddedPictures
                  home = { draft.design }
                  names = { draft.pictures ?? [] }
                />
              ),
              name,
              throwAway: () => {
                dropDraft(name);

                return () => restoreDraft(name, draft, isPressed);
              },
            },
          ]
        : [],
    ),
    ...Object.entries(parts).flatMap(([ name, draft ]) =>
      isGone(draft.home) && !isAsBefore(draft) && !isPressed(draft.key)
        ? [
            {
              ...draft,
              called:    calledPart(draft.to),
              name,
              throwAway: () => {
                dropPartDraft(name);

                return () => restorePartDraft(name, draft, isPressed);
              },
            },
          ]
        : [],
    ),
  ];
  const homeListJSX = [ ...new Set(left.map(({ home }) => home)) ].map((home) => {
    const lineListJSX = left
      .filter((one) => one.home === home)
      .map(({ called, more, name, text, throwAway }) => {
        return (
          <li key = { name } className = 'flex flex-col gap-1'>
            <p className = 'text-xs text-muted-foreground'>{ called }</p>
            <p className = 'wrap-anywhere whitespace-pre-wrap select-text'>
              <LinkedWords>{ text }</LinkedWords>
            </p>
            { more }
            <Button
              className = '-ml-2.5 self-start'
              size = 'sm'
              variant = 'ghost'
              onClick = { () =>
                offerUndo(`thrown away: your words on ${ called }`, throwAway())
              }>
              throw away
            </Button>
          </li>
        );
      });

    return (
      <section
        key = { home }
        aria-label = { `typed and not saved in ${ home }` }
        className = 'well mx-2 flex flex-col gap-2 rounded-2xl px-3.5 py-3 text-sm'
        data-left-behind = { home }>
        <h2 className = 'font-medium'>typed and not saved in { home }</h2>
        <ul className = 'flex flex-col gap-3'>{ lineListJSX }</ul>
      </section>
    );
  });

  return homeListJSX;
};

/** a line he opened and typed nothing in holds what the part says */
const isAsBefore = ({ text, to }: PartLine) =>
  text.trim() === '' || (to.is === 'old' && text === to.was);
const calledPart = (to: PartLine[ 'to' ]): string => {
  if (to.is === 'old') return plainWords(to.was).trim() || to.part;

  return `a new ${ to.is === 'arrow' ? 'arrow' : to.kind }`;
};

type PartLine = ReturnType<typeof usePartDrafts>[ string ];

interface Left {
  called:    string;
  home:      string;
  more?:     ReactNode;
  name:      string;
  text:      string;
  /** what it gives brings them back */
  throwAway: () => () => void;
}
