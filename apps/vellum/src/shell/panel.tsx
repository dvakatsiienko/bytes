import type { ReactNode } from 'react';
import { cn } from 'cn';

import type { JobView } from '../../wire/index.ts';
import { commentsPath, jobPath } from '../../wire/index.ts';
import { looseCommentsOf, openCountOf, RoundBar } from '@/asks';
import { LeftNote, needsYou } from '@/comments';
import { handleLinkClick } from '@/nav';
import { UnsavedPresses } from '@/outbox';
import { Keys } from '@/shell/keys';
import { Lens } from '@/shell/lens';

/** the panel's frame: the job's name, the way between asks and comments, the round's bar and the keys */
export const Panel = (props: PanelProps) => {
  return (
    <div className = 'flex h-full min-h-0 flex-col'>
      <header className = 'relative z-10 flex items-center gap-2.5 pt-3.5 pr-3.5 pb-3 pl-5.5'>
        <a
          className = 'flex items-center gap-2 rounded-md text-base font-semibold tracking-[-0.01em] transition-colors hover:text-muted-foreground'
          href = '/'
          onClick = { handleLinkClick }>
          <Lens />
          loupe
        </a>
        <h1
          className = 'min-w-0 truncate text-sm font-normal text-muted-foreground'
          title = { props.job.title }>
          <a
            className = 'block truncate rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
            href = { jobPath(props.job.name) }
            onClick = { handleLinkClick }>
            { props.job.title }
          </a>
        </h1>
        <span className = 'shrink-0 text-xs text-muted-foreground tabular-nums'>
          round { props.job.round }
        </span>
        <Keys shows = { props.shows } />
      </header>
      <nav
        aria-label = 'asks and comments'
        className = 'well mx-3.5 flex gap-1 rounded-xl p-1'>
        <Tab
          count = { openCountOf(props.job.asks) }
          href = { jobPath(props.job.name) }
          isCurrent = { props.shows === 'asks' }
          total = { props.job.asks.length }>
          asks
        </Tab>
        <Tab
          count = { needsYou(props.job.comments) + looseCommentsOf(props.job) }
          href = { commentsPath(props.job.name) }
          isCurrent = { props.shows === 'comments' }
          total = {
            props.job.comments.filter(({ state }) => state === 'open').length
          }>
          comments
        </Tab>
      </nav>
      { props.children }
      { props.shows === 'asks' ? (
        <LeftNote job = { props.job } writingNow = { props.writingNow } />
      ) : null }
      <UnsavedPresses
        isServerGone = { props.isServerGone }
        job = { props.job.name }
        isGone = { ({ id, question }) =>
          !props.job.asks.some(
            (ask) =>
              ask.id === id &&
              (question === undefined || question === ask.question),
          )
        }
      />
      <RoundBar isServerGone = { props.isServerGone } job = { props.job } />
    </div>
  );
};

/** a place of its own, so Back works; the count is what waits for him there */
const Tab = (props: TabProps) => {
  return (
    <a
      aria-current = { props.isCurrent ? 'page' : undefined }
      href = { props.href }
      className = { cn(
        'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[9px] text-sm font-medium transition-colors outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-ring',
        props.isCurrent ? 'tile text-foreground' : 'text-muted-foreground',
      ) }
      onClick = { handleLinkClick }>
      { props.children }
      { props.count > 0 ? (
        <span className = 'min-w-4.5 rounded-full bg-primary px-1.5 text-center text-xs/4.5 font-semibold text-primary-foreground tabular-nums'>
          { props.count }
        </span>
      ) : (
        <span className = 'text-xs font-normal text-muted-foreground tabular-nums empty:hidden'>
          { props.total || null }
        </span>
      ) }
    </a>
  );
};

interface TabProps {
  children:  string;
  count:     number;
  href:      string;
  isCurrent: boolean;
  /** all that is there, said while nothing waits for him */
  total:     number;
}

interface PanelProps {
  children:     ReactNode;
  isServerGone: boolean;
  job:          JobView;
  shows:        'asks' | 'comments';
  /** the line that is open on a board right now */
  writingNow:   string | undefined;
}
