import { useEffect, useState } from 'react';

import type { JobView } from '../../wire/index.ts';
import { jobPath } from '../../wire/index.ts';
import { looseCommentsOf, openCountOf, useJobGlances, useJobs } from '@/asks';
import { BoardPicture } from '@/board';
import { timeOf } from '@/clock';
import { needsYou } from '@/comments';
import { handleLinkClick } from '@/nav';
import { unsavedOf, UnsavedPresses, useOutbox } from '@/outbox';
import { Lens } from '@/shell/lens';
import { errorText } from '@/shell/section';
import { setTab } from '@/shell/tab.ts';
import { UndoLines } from '@/undo';

/** the app's root: every job this server holds, also where a link to a job that is not there lands */
export const JobList = (props: { missing?: string }) => {
  const jobs = useJobs();
  const outbox = useOutbox();
  useEffect(() => {
    setTab('vellum', 0);
  }, []);

  // a job that is gone, or not heard of while the server is down, has no line to say it on
  const unlistedJobs = new Set(
    outbox.presses.flatMap(({ job }) =>
      jobs.data?.includes(job) ? [] : [ job ],
    ),
  );
  const names = jobs.data ?? [];
  const { pending, views } = useJobGlances(names);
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
          .map((job) => {
            const view = views.get(job);

            return { job, view, waits: view ? waitsOf(view) : '' };
          })
          .toSorted(
            (a, b) =>
              Number(b.waits !== '') - Number(a.waits !== '') ||
              (b.view?.movedAt ?? '').localeCompare(a.view?.movedAt ?? ''),
          );
  const jobListJSX = order.map(({ job, view, waits }) => {
    const isReading = pending.has(job);
    const unsaved = unsavedOf(outbox, job).length;

    return (
      <li
        key = { job }
        className = 'tile group relative flex flex-col gap-3 rounded-3xl p-3 transition-[translate] duration-150 ease-out hover:-translate-y-0.5 has-focus-visible:-translate-y-0.5'>
        <JobPicture job = { job } view = { view } />
        <div className = 'flex flex-col gap-0.5 px-2 pb-1.5'>
          <a
            className = 'self-start rounded-sm text-[17px]/6 font-semibold tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid'
            href = { jobPath(job) }
            onClick = { handleLinkClick }>
            { job }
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
      aria-busy = { jobs.isPending || isPending }
      className = 'loupe-desk flex min-h-dvh flex-col items-center px-6 py-[12vh] max-md:py-8'>
      <div className = 'flex w-full max-w-4xl flex-col gap-6'>
        <header className = 'flex items-center gap-3'>
          <Lens className = 'size-8' />
          <h1 className = 'text-3xl font-semibold tracking-[-0.03em]'>jobs</h1>
        </header>
        { props.missing === undefined ? null : (
          <p
            className = 'slab self-start rounded-2xl px-4 py-3 text-sm'
            role = 'alert'>
            no job named «{ props.missing }»
          </p>
        ) }
        { jobs.error ? (
          <p
            className = 'slab self-start rounded-2xl px-4 py-3 text-sm text-destructive'
            role = 'alert'>
            { errorText(jobs.error) }
          </p>
        ) : null }
        { jobs.data?.length === 0 ? (
          <p className = 'text-sm text-desk-ink'>
            none yet: a job is a folder with an asks.json
          </p>
        ) : null }
        <ul className = 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4'>
          { jobListJSX }
        </ul>
        <UndoLines />
        { [ ...unlistedJobs ].map((job) => {
          return <UnsavedPresses key = { job } isNamed job = { job } />;
        }) }
      </div>
    </main>
  );
};

const LATE_MS = 800;

/** the board that waits for him, in front of the next one: a job is known by its picture before its name is read */
const JobPicture = (props: { job: string; view: JobView | undefined }) => {
  const boards = props.view ? sheetsOf(props.view) : [];
  const sheetListJSX = boards.map((board, index) => {
    return (
      <div
        key = { board.file }
        className = 'sheet absolute overflow-hidden rounded-t-lg bg-card'
        style = {{
          height: SHEET.h,
          left:   SHEET.x + index * SHEET.shift,
          top:    SHEET.y - index * SHEET.lift,
          width:  SHEET.w,
          zIndex: -index,
        }}>
        <BoardPicture board = { board } job = { props.job } width = { SHEET.w } />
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

/** two are enough to know a job by, and a list of jobs stays light */
const sheetsOf = ({ asks, boards, comments }: JobView) => {
  const first =
    asks.find((ask) => ask.state === 'open' && !ask.isMoved)?.board ??
    comments.find(({ turn }) => turn === 'dima')?.board;
  const front = boards.find(({ file }) => file === first) ?? boards[ 0 ];

  return front
    ? [ front, ...boards.filter((board) => board !== front).slice(0, 1) ]
    : [];
};

/** what waits for him in a job, in words; nothing when nothing does */
const waitsOf = (view: JobView) => {
  const asks = openCountOf(view.asks);
  const comments = needsYou(view.comments) + looseCommentsOf(view);

  return [
    asks > 0 ? `${ asks } ${ asks === 1 ? 'ask' : 'asks' }` : '',
    comments > 0
      ? `${ comments } ${ comments === 1 ? 'comment' : 'comments' }`
      : '',
  ]
    .filter(Boolean)
    .join(', ');
};
