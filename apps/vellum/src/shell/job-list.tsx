import { useEffect } from 'react';

import { jobPath } from '../../wire/index.ts';
import { useJobGlance, useJobs } from '@/asks';
import { boundsOf } from '@/geometry';
import { handleLinkClick } from '@/nav';
import { unsavedOf, UnsavedPresses, useOutbox } from '@/outbox';
import { Lens } from '@/shell/lens';
import { errorText } from '@/shell/section';
import { setTab } from '@/shell/tab.ts';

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
  const jobListJSX = (jobs.data ?? []).map((job) => {
    const unsaved = unsavedOf(outbox, job).length;

    return (
      <li
        key = { job }
        className = 'tile group relative flex flex-col gap-3 rounded-3xl p-3 transition-[translate] duration-150 ease-out hover:-translate-y-0.5'>
        <JobMap job = { job } />
        <div className = 'flex flex-col gap-0.5 px-2 pb-1.5'>
          <a
            className = 'text-[17px]/6 font-semibold tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring'
            href = { jobPath(job) }
            onClick = { handleLinkClick }>
            { job }
          </a>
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
      aria-busy = { jobs.isPending }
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
            none yet — a job is a folder with an asks.json
          </p>
        ) : null }
        <ul className = 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4'>
          { jobListJSX }
        </ul>
        { [ ...unlistedJobs ].map((job) => {
          return <UnsavedPresses key = { job } isNamed job = { job } />;
        }) }
      </div>
    </main>
  );
};

/** the job's boards as they lie on its desk, small: a job is known by its shape before its name is read */
const JobMap = (props: { job: string }) => {
  const view = useJobGlance(props.job);
  const boards = view?.boards ?? [];
  const bounds = boundsOf(boards);
  const boardListJSX = boards.map((board) => {
    return (
      <rect
        key = { board.file }
        className = 'fill-card stroke-foreground/25'
        height = { board.h }
        rx = { bounds.w / 160 }
        vectorEffect = 'non-scaling-stroke'
        width = { board.w }
        x = { board.x - bounds.x }
        y = { board.y - bounds.y }
      />
    );
  });

  return (
    <div className = 'well relative h-36 rounded-2xl p-4'>
      <svg
        aria-hidden
        className = 'size-full overflow-visible'
        preserveAspectRatio = 'xMidYMid meet'
        viewBox = { `0 0 ${ bounds.w } ${ bounds.h }` }>
        { boardListJSX }
      </svg>
    </div>
  );
};
