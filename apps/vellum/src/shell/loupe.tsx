import { useEffect } from 'react';
import { BuildBadge } from '@ui/kit/components/build-badge';

import { askIdOf, parseRoute } from '../../wire/index.ts';
import { AskPanel, isMissing, openCountOf, useJob } from '@/asks';
import { usePath } from '@/nav';
import { JobList } from '@/shell/job-list';
import { errorText, Section } from '@/shell/section';
import { setTab, tabTitle } from '@/shell/tab.ts';
import { Surface } from '@/surface';

/** the boards on the left, the asks on the right; the path says which job, and which ask is open */
export const Loupe = () => {
  const target = parseRoute(usePath());
  const job = useJob(target.job);
  const isGone = isMissing(job.error);
  const openCount = job.data ? openCountOf(job.data.asks) : 0;

  useEffect(() => {
    if (!job.data || isGone) return;
    setTab(tabTitle(job.data.name, openCount), openCount);
  }, [ job.data, isGone, openCount ]);

  if (target.job === '') return <JobList />;
  if (isGone) return <JobList missing = { target.job } />;
  if (job.isPending) return <main aria-busy className = 'h-dvh bg-desk' />;
  if (!job.data)
    return (
      <main className = 'grid h-dvh place-items-center bg-desk p-6'>
        <div
          className = 'flex max-w-lg flex-col gap-2 rounded-xl border bg-card p-6'
          role = 'alert'>
          <h1 className = 'text-xl font-semibold'>loupe cannot read the job</h1>
          <p className = 'font-mono text-xs text-muted-foreground select-all'>
            { errorText(job.error) }
          </p>
          <p className = 'text-sm text-muted-foreground'>
            fix the file it names; the page reloads by itself when it changes
          </p>
        </div>
      </main>
    );

  const askId = askIdOf(target);
  const ask = job.data.asks.find((candidate) => candidate.id === askId);
  const framed =
    target.kind === 'board'
      ? target.board
      : job.data.boards.find((board) => board.file === ask?.board)?.name;

  return (
    <main className = 'flex h-dvh min-h-0 overflow-hidden bg-desk'>
      <div className = 'relative min-w-0 flex-1'>
        { job.isError ? (
          <p
            className = 'absolute top-12 left-1/2 z-10 w-max max-w-[70%] -translate-x-1/2 rounded-lg border bg-background px-3 py-2 text-sm shadow-sm'
            role = 'alert'>
            <span className = 'font-medium'>showing the last good version</span>{ ' ' }
            <span className = 'text-muted-foreground'>
              { errorText(job.error) }
            </span>
          </p>
        ) : null }
        <Section name = 'surface'>
          <Surface
            boards = { job.data.boards }
            framed = { framed }
            job = { job.data.name }
            place = { askId ?? framed ?? 'overview' }
            title = { job.data.title }
            pin = {
              ask && !ask.isMoved ? { board: ask.board, id: ask.id } : undefined
            }
            onPress = { leaveLine }
          />
        </Section>
        <div className = 'absolute top-3 left-3 rounded-lg border bg-background/90 px-1 shadow-sm empty:hidden'>
          <BuildBadge placement = 'inline' />
        </div>
      </div>
      <aside className = 'flex w-[380px] shrink-0 flex-col border-l bg-background'>
        <Section name = 'panel'>
          <AskPanel
            // a job of its own: a line left open is saved in the job it was typed in
            key = { job.data.name }
            job = { job.data }
            target = { target }
          />
        </Section>
      </aside>
    </main>
  );
};

/** the surface swallows the press, so the note line would keep the focus and its words unsaved */
const leaveLine = () => {
  if (document.activeElement instanceof HTMLTextAreaElement)
    document.activeElement.blur();
};
