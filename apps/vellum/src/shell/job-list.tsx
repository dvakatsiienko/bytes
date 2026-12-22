import { useEffect } from 'react';

import { jobPath } from '../../wire/index.ts';
import { useJobs } from '@/asks';
import { handleLinkClick } from '@/nav';
import { unsavedOf, UnsavedPresses, useOutbox } from '@/outbox';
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
      <li key = { job }>
        <a
          className = 'block rounded-md px-3 py-2 text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
          href = { jobPath(job) }
          onClick = { handleLinkClick }>
          { job }
          { unsaved > 0 ? (
            <span className = 'ml-2 font-normal text-destructive tabular-nums'>
              { unsaved } not saved yet
            </span>
          ) : null }
        </a>
      </li>
    );
  });

  return (
    <main
      aria-busy = { jobs.isPending }
      className = 'grid min-h-dvh place-items-center bg-desk p-6'>
      <div className = 'flex w-full max-w-sm flex-col gap-3 rounded-xl border bg-card p-6'>
        { props.missing === undefined ? null : (
          <p className = 'text-sm' role = 'alert'>
            no job named «{ props.missing }»
          </p>
        ) }
        <h1 className = 'text-xl font-semibold'>jobs</h1>
        { jobs.error ? (
          <p className = 'text-sm text-destructive' role = 'alert'>
            { errorText(jobs.error) }
          </p>
        ) : null }
        { jobs.data?.length === 0 ? (
          <p className = 'text-sm text-muted-foreground'>
            none yet — a job is a folder with an asks.json
          </p>
        ) : null }
        <ul className = '-mx-3'>{ jobListJSX }</ul>
        { [ ...unlistedJobs ].map((job) => {
          return <UnsavedPresses key = { job } isNamed job = { job } />;
        }) }
      </div>
    </main>
  );
};
