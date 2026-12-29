import { useEffect, useState } from 'react';

import type { DesignView } from '../../wire/index.ts';
import { designPath } from '../../wire/index.ts';
import { openCountOf, useDesignGlances, useDesigns } from '@/asks';
import { timeOf } from '@/clock';
import { needsYou } from '@/comments';
import { SERVER_AWAY } from '@/http';
import { handleLinkClick } from '@/nav';
import { unsavedOf, UnsavedPresses, useOutbox } from '@/outbox';
import { ScreenPicture } from '@/screen';
import { Head } from '@/shell/head';
import { useReadError } from '@/shell/new-build';
import { setTab } from '@/shell/tab.ts';
import { UndoLines } from '@/undo';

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

            return { design, view, waits: view ? waitsOf(view) : '' };
          })
          .toSorted(
            (a, b) =>
              Number(b.waits !== '') - Number(a.waits !== '') ||
              (b.view?.movedAt ?? '').localeCompare(a.view?.movedAt ?? ''),
          );
  const designListJSX = order.map(({ design, view, waits }) => {
    const isReading = pending.has(design);
    const unsaved = unsavedOf(outbox, design).length;

    return (
      <li
        key = { design }
        className = 'tile group relative flex flex-col gap-3 rounded-3xl p-3 transition-[translate] duration-150 ease-out hover:-translate-y-0.5 has-focus-visible:-translate-y-0.5'>
        <DesignPicture design = { design } view = { view } />
        <div className = 'flex flex-col gap-0.5 px-2 pb-1.5'>
          <a
            className = 'self-start rounded-sm text-[17px]/6 font-semibold tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid'
            href = { designPath(design) }
            onClick = { handleLinkClick }>
            { design }
          </a>
          { view ? (
            <span className = 'absolute right-5 text-xs/6 text-muted-foreground tabular-nums'>
              round { view.round }
            </span>
          ) : null }
          <p className = 'flex items-center gap-2 text-sm text-muted-foreground tabular-nums'>
            { waits ? (
              <>
                <span aria-hidden className = 'lamp mx-1' />
                <span className = 'font-medium text-foreground'>{ waits }</span>
              </>
            ) : (
              <span>
                { view
                  ? 'nothing waits for you'
                  : isReading
                    ? 'reading it'
                    : 'it cannot be read' }
              </span>
            ) }
            { view?.movedAt ? (
              <time
                className = 'ml-auto text-xs'
                dateTime = { view.movedAt }
                title = 'when something in it last changed'>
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
          <p className = 'text-sm text-desk-ink'>
            none yet: a design is a folder with an asks.json
          </p>
        ) : null }
        <ul className = 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4'>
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
    asks.find((ask) => ask.state === 'open' && !ask.isMoved)?.screen ??
    comments.find(({ turn }) => turn === 'dima')?.screen;
  const front = screens.find(({ file }) => file === first) ?? screens[ 0 ];

  return front
    ? [ front, ...screens.filter((screen) => screen !== front).slice(0, 1) ]
    : [];
};

/** what waits for him in a design, in words; nothing when nothing does */
const waitsOf = (view: DesignView) => {
  const asks = openCountOf(view.asks);
  const comments = needsYou(view.comments);

  return [
    asks > 0 ? `${ asks } ${ asks === 1 ? 'decision' : 'decisions' }` : '',
    comments > 0
      ? `${ comments } ${ comments === 1 ? 'comment' : 'comments' }`
      : '',
  ]
    .filter(Boolean)
    .join(', ');
};
