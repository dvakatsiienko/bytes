import type { ReactNode } from 'react';
import { cn } from 'cn';

import { openCountOf, RoundBar } from '@/asks';
import { LeftNote, needsYou } from '@/comments';
import { KeyCaps } from '@/keys';
import type { TabLink } from '@/nav';
import { handleLinkClick, openInPlace } from '@/nav';
import type { DesignInForce } from '@/outbox';
import { UnsavedPresses } from '@/outbox';
import { FoldButton } from '@/shell/fold';
import { UndoLines } from '@/undo';

/** the panel's frame: the way between decisions and comments, and the round's bar */
export const Panel = (props: PanelProps) => {
  const decisions = openCountOf(props.design.asks);
  const comments = needsYou(props.design.comments);

  return (
    <div className = 'flex h-full min-h-0 flex-col'>
      <header className = 'flex items-center gap-2 px-3.5 pt-3.5'>
        <nav
          aria-label = 'decisions and comments'
          className = 'well flex flex-1 gap-1 rounded-xl p-1'>
          <Tab
            act = 'decisions'
            count = { decisions }
            isCurrent = { props.shows === 'asks' }
            link = { props.tabs.decisions }>
            decisions
          </Tab>
          <Tab
            act = 'comments'
            count = { comments }
            isCurrent = { props.shows === 'comments' }
            link = { props.tabs.comments }
            news = { props.design.comments.filter(({ isNew }) => isNew).length }>
            comments
          </Tab>
        </nav>
        <FoldButton onFold = { props.onFold } />
      </header>
      { props.design.brokenReplies.length > 0 ? (
        <p className = 'px-5.5 pt-3 text-sm text-destructive' role = 'alert'>
          a line of what was said cannot be read:{ ' ' }
          { props.design.brokenReplies.join(', ') }
        </p>
      ) : null }
      { props.design.leftFile === undefined ? null : (
        <p className = 'px-5.5 pt-3 text-sm text-destructive' role = 'alert'>
          { props.design.leftFile } is not read: there is a newer list beside it
        </p>
      ) }
      { props.children }
      { props.shows === 'asks' ? (
        <LeftNote design = { props.design } writingNow = { props.writingNow } />
      ) : null }
      <UndoLines />
      <UnsavedPresses
        design = { props.design.name }
        isServerGone = { props.isServerGone }
        round = { props.design.round }
        placeOf = { ({ id, question }) => {
          const ask = props.design.asks.find(
            (one) =>
              one.id === id &&
              (question === undefined || question === one.question),
          );
          if (!ask) return 'gone';

          return ask.isMoved ? 'moved' : 'here';
        } }
      />
      <RoundBar
        design = { props.design }
        isServerGone = { props.isServerGone }
        nextPath = { props.nextPath }
        waiting = { props.shows === 'comments' ? comments : decisions }
      />
    </div>
  );
};

/** it opens the first that waits for him there; with none the view stays where he looks. The count is what waits */
const Tab = (props: TabProps) => {
  return (
    <a
      aria-current = { props.isCurrent ? 'page' : undefined }
      href = { props.link.path }
      className = { cn(
        'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[9px] text-sm font-medium transition-colors outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-ring',
        props.isCurrent ? 'tile text-foreground' : 'text-muted-foreground',
      ) }
      onClick = { props.link.isPlace ? handleLinkClick : openInPlace }>
      { props.children }
      { props.count > 0 ? (
        <span className = 'min-w-4.5 rounded-full bg-primary px-1.5 text-center text-xs/4.5 font-semibold text-primary-foreground tabular-nums'>
          { props.count }
        </span>
      ) : null }
      { props.news ? (
        <span
          className = 'min-w-4.5 rounded-full border border-current/45 px-1.5 text-center text-xs/4 tabular-nums'
          data-news = { props.news }
          title = { newsOf(props.news) }>
          <span aria-hidden>{ props.news }</span>
          <span className = 'sr-only'>, { newsOf(props.news) }</span>
        </span>
      ) : null }
      <span aria-hidden className = 'contents'>
        <KeyCaps of = { props.act } />
      </span>
    </a>
  );
};

const newsOf = (count: number) =>
  count === 1 ? '1 new answer' : `${ count } new answers`;

interface TabProps {
  act:       'comments' | 'decisions';
  children:  string;
  count:     number;
  isCurrent: boolean;
  link:      TabLink;
  /** what an agent resolved since he looked: news, and nothing he must do */
  news?:     number;
}

interface PanelProps {
  children:     ReactNode;
  isServerGone: boolean;
  design:       DesignInForce;
  /** the next that waits for him on this tab, after the open one */
  nextPath:     string;
  onFold:       () => void;
  shows:        'asks' | 'comments';
  tabs:         { comments: TabLink; decisions: TabLink };
  /** the line that is open on a screen right now */
  writingNow:   string | undefined;
}
