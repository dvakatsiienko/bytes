import { Kbd } from '@ui/kit/components/kbd';
import { CornerDownLeftIcon, SearchIcon } from 'lucide-react';

import type { JobView, Route } from '../../wire/index.ts';
import { askIdOf, jobPath } from '../../wire/index.ts';
import { AskList } from '@/asks/ask-list';
import { RoundBar, RoundSummary } from '@/asks/round-status';
import { handleLinkClick } from '@/nav';

/** the panel's frame: the job's name, the list, the round's bar and the keys it takes */
export const AskPanel = (props: AskPanelProps) => {
  const askId = askIdOf(props.target);
  const active = props.job.asks.find((ask) => ask.id === askId);

  return (
    <div className = 'flex h-full min-h-0 flex-col'>
      <header className = 'flex items-center gap-3 border-b px-5 py-3'>
        <a
          className = 'flex items-center gap-1.5 rounded-md text-base font-semibold hover:text-loupe'
          href = '/'
          onClick = { handleLinkClick }>
          <SearchIcon
            aria-hidden
            className = 'size-4 text-loupe'
            strokeWidth = { 2.5 }
          />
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
        <span className = 'ml-auto shrink-0 text-xs text-muted-foreground tabular-nums'>
          round { props.job.round }
        </span>
      </header>
      { active ? null : (
        <div className = 'border-b px-5 py-4 text-sm text-muted-foreground'>
          <RoundSummary job = { props.job } />
        </div>
      ) }
      <div className = 'min-h-0 flex-1 overflow-y-auto py-1'>
        <AskList active = { active } job = { props.job } />
      </div>
      <RoundBar job = { props.job } />
      <footer className = 'flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-5 py-2.5 text-xs text-muted-foreground [&_kbd]:text-foreground'>
        <span>
          <Kbd>1</Kbd>–<Kbd>9</Kbd> pick
        </span>
        <span>
          <Kbd>
            <CornerDownLeftIcon />
          </Kbd>{ ' ' }
          tick
        </span>
        <span>
          <Kbd>⌘</Kbd>{ ' ' }
          <Kbd>
            <CornerDownLeftIcon />
          </Kbd>{ ' ' }
          or hold the tick: send now
        </span>
        <span>
          <Kbd>j</Kbd> <Kbd>k</Kbd> next, previous
        </span>
        <span>
          <Kbd>esc</Kbd> back to panning
        </span>
      </footer>
    </div>
  );
};

interface AskPanelProps {
  job:    JobView;
  target: Route;
}
