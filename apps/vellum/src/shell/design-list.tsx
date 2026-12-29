import { useEffect, useState } from 'react';
import { cn } from 'cn';

import type { DesignView } from '../../wire/index.ts';
import { designPath } from '../../wire/index.ts';
import { isOpenToHim, useDesignGlances, useDesigns } from '@/asks';
import { timeOf } from '@/clock';
import { nextNeedsYou } from '@/comments';
import { SERVER_AWAY } from '@/http';
import { handleLinkClick } from '@/nav';
import { unsavedOf, UnsavedPresses, useOutbox } from '@/outbox';
import { ScreenPicture } from '@/screen';
import { Head } from '@/shell/head';
import { useReadError } from '@/shell/new-build';
import { setTab } from '@/shell/tab.ts';
import { UndoLines } from '@/undo';
import { plainWords } from '@/words';

/** the app's root: every design this server holds, also where a link to a design that is not there lands */
export const DesignList = (props: { missing?: string }) => {
  const designs = useDesigns();
  const why = useReadError(designs.error);
  const outbox = useOutbox();
  useEffect(() => {
    setTab('vellum', 0);
  }, []);

  // a design that is gone, or not heard of while the server is down, has no line to say it on
  const unlistedDesigns = new Set(
    outbox.presses.flatMap(({ design }) =>
      designs.data?.includes(design) ? [] : [ design ],
    ),
  );
  const names = designs.data ?? [];
  const { pending, views } = useDesignGlances(names);
  const isPending = pending.size > 0;
  // drawn once all are read, so none moves under his pointer, and one that hangs holds back no other for long
  const [ isLate, setIsLate ] = useState(false);
  const hasNames = names.length > 0;
  useEffect(() => {
    if (!hasNames) return;
    const timer = setTimeout(() => setIsLate(true), LATE_MS);

    return () => clearTimeout(timer);
  }, [ hasNames ]);
  // the ones that wait first, the newest first
  const order =
    isPending && !isLate
      ? []
      : names
          .map((design) => {
            const view = views.get(design);

            return { design, view, waits: view && waitsOf(view) };
          })
          .toSorted(
            (a, b) =>
              Number(!!b.waits) - Number(!!a.waits) ||
              (b.view?.movedAt ?? '').localeCompare(a.view?.movedAt ?? ''),
          );
  const designListJSX = order.map(({ design, view, waits }) => {
    const isReading = pending.has(design);
    const unsaved = unsavedOf(outbox, design).length;

    return (
      <li
        key = { design }
        className = 'tile group relative flex flex-col gap-4 rounded-3xl p-4 transition-[translate] duration-150 ease-out hover:-translate-y-0.5 has-focus-visible:-translate-y-0.5'>
        <DesignPicture design = { design } view = { view } />
        <div className = 'flex grow flex-col gap-1.5 px-2 pb-2'>
          <a
            className = 'self-start rounded-sm text-[17px]/6 font-semibold tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid'
            href = { designPath(design) }
            title = {
              waits &&
              `${ waits.counts.map(({ says }) => says).join(', ') }: ${ waits.words }`
            }
            onClick = { handleLinkClick }>
            { design }
          </a>
          { view ? (
            <span className = 'absolute right-6 text-xs/6 text-muted-foreground tabular-nums'>
              round { view.round }
            </span>
          ) : null }
          { waits ? (
            <p className = 'flex gap-2 text-sm/5'>
              <span aria-hidden className = 'lamp mx-1 mt-1.25 shrink-0' />
              <span className = 'line-clamp-2 font-medium wrap-anywhere'>
                { waits.words }
              </span>
            </p>
          ) : null }
          <p className = 'mt-auto flex min-h-5 items-center gap-1.5 text-sm text-muted-foreground tabular-nums'>
            { waits ? (
              <>
                { waits.counts.map((count) => {
                  return <Count key = { count.of } { ...count } />;
                }) }
              </>
            ) : view ? null : (
              <span>{ isReading ? 'reading it' : 'it cannot be read' }</span>
            ) }
            { view?.movedAt ? (
              <time
                className = 'ml-auto text-xs'
                dateTime = { view.movedAt }
                title = 'last change'>
                { timeOf(view.movedAt) }
              </time>
            ) : null }
          </p>
          { unsaved > 0 ? (
            <span className = 'text-sm text-destructive tabular-nums'>
              { unsaved } not saved yet
            </span>
          ) : null }
        </div>
      </li>
    );
  });

  return (
    <main
      aria-busy = { designs.isPending || isPending }
      className = 'lens-desk flex min-h-dvh flex-col items-center px-6 pt-[max(5.5rem,12vh)] pb-[12vh] max-md:pt-22 max-md:pb-8'>
      <Head keys = 'list' mode = 'designs' />
      <div className = 'flex w-full max-w-4xl flex-col gap-6'>
        { props.missing === undefined ? null : (
          <p
            className = 'slab self-start rounded-2xl px-4 py-3 text-sm'
            role = 'alert'>
            no design named «{ props.missing }»
          </p>
        ) }
        { designs.error ? (
          <p
            className = 'slab self-start rounded-2xl px-4 py-3 text-sm text-destructive'
            role = 'alert'>
            { why }
          </p>
        ) : null }
        { designs.data?.length === 0 ? (
          <p className = 'text-sm text-desk-ink'>no designs yet</p>
        ) : null }
        <ul className = 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-6'>
          { designListJSX }
        </ul>
        <UndoLines />
        { [ ...unlistedDesigns ].map((design) => {
          return (
            <UnsavedPresses
              key = { design }
              isNamed
              design = { design }
              isServerTold = { why === SERVER_AWAY }
            />
          );
        }) }
      </div>
    </main>
  );
};

const LATE_MS = 800;

/** the screen that waits for him, in front of the next one: a design is known by its picture before its name is read */
const DesignPicture = (props: {
  design: string;
  view:   DesignView | undefined;
}) => {
  const screens = props.view ? sheetsOf(props.view) : [];
  const sheetListJSX = screens.map((screen, index) => {
    return (
      <div
        key = { screen.file }
        className = 'sheet absolute overflow-hidden rounded-t-lg bg-card'
        style = {{
          height: SHEET.h,
          left:   SHEET.x + index * SHEET.shift,
          top:    SHEET.y - index * SHEET.lift,
          width:  SHEET.w,
          zIndex: -index,
        }}>
        <ScreenPicture
          files = { props.view?.screenFiles ?? '' }
          screen = { screen }
          width = { SHEET.w }
        />
      </div>
    );
  });

  return (
    <div className = 'well relative isolate h-44 overflow-hidden rounded-2xl'>
      { sheetListJSX }
    </div>
  );
};
/** the front sheet, and how far the one behind it looks out, in px */
const SHEET = { h: 200, lift: 14, shift: 22, w: 236, x: 16, y: 32 };

/** two are enough to know a design by, and a list of designs stays light */
const sheetsOf = ({ asks, screens, comments }: DesignView) => {
  const first =
    asks.find(isOpenToHim)?.screen ??
    comments.find(({ turn }) => turn === 'dima')?.screen;
  const front = screens.find(({ file }) => file === first) ?? screens[ 0 ];

  return front
    ? [ front, ...screens.filter((screen) => screen !== front).slice(0, 1) ]
    : [];
};

/** what waits for him in a design: the first of it in its own words, a decision before a comment, and how many of each */
const waitsOf = ({ asks, comments }: DesignView) => {
  const decisions = asks.filter(isOpenToHim);
  const waiting = comments.filter(({ turn }) => turn === 'dima');
  // the one a click on the card opens
  const next = nextNeedsYou(comments);
  const first =
    decisions[ 0 ]?.question ??
    comments.find(({ number }) => number === next)?.words[ 0 ]?.text;

  return first === undefined
    ? undefined
    : {
        counts: [
          ...countOf(decisions.length, 'decision'),
          ...countOf(waiting.length, 'comment'),
        ],
        words: plainWords(first),
      };
};

const countOf = (count: number, of: 'comment' | 'decision') =>
  count === 0
    ? []
    : [{ count, of, says: `${ count } ${ of }${ count === 1 ? '' : 's' }` }];

/** the number alone, as on the tabs of the panel, of comments in the drop they have on a screen: what it counts is on the card's hover, and read aloud */
const Count = (props: ReturnType<typeof countOf>[ number ]) => {
  return (
    <span
      className = { cn(
        'min-w-4.5 rounded-full bg-primary px-1.5 text-center text-xs/4.5 font-semibold text-primary-foreground',
        props.of === 'comment' && 'rounded-bl-[3px]',
      ) }>
      <span aria-hidden>{ props.count }</span>
      <span className = 'sr-only'>{ props.says }</span>
    </span>
  );
};
