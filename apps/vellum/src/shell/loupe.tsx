import { useEffect } from 'react';
import { BuildBadge } from '@ui/kit/components/build-badge';

import { askIdOf, parseRoute } from '../../wire/index.ts';
import { AskPanel, openCountOf, useJob } from '@/asks';
import { usePath } from '@/nav';
import { errorText, Section } from '@/shell/section';
import { faviconSvg, tabTitle } from '@/shell/tab.ts';
import { Surface } from '@/surface';

/** the boards on the left, the asks on the right; the path says which ask is open */
const overview = { job: '', kind: 'overview' } as const;

export const Loupe = () => {
  const job = useJob();
  const route = parseRoute(usePath());
  const openCount = job.data ? openCountOf(job.data.asks) : 0;

  // one job per server: a path naming another job lands on this job's overview, never on its asks
  const jobName = job.data?.name;
  const isOtherJob = Boolean(jobName && route.job && route.job !== jobName);
  const target = isOtherJob ? overview : route;
  useEffect(() => {
    if (isOtherJob && jobName) history.replaceState(null, '', `/${ jobName }`);
  }, [ isOtherJob, jobName ]);

  useEffect(() => {
    if (!job.data) return;
    document.title = tabTitle(job.data.name, openCount);
    const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]');
    if (icon)
      icon.href = `data:image/svg+xml,${ encodeURIComponent(faviconSvg(openCount)) }`;
  }, [ job.data, openCount ]);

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
          <AskPanel job = { job.data } target = { target } />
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
