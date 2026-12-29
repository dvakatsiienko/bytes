import type { ReactNode } from 'react';
import { cn } from 'cn';

import {
  askPath,
  commentPath,
  commentsPath,
  designPath,
} from '../../wire/index.ts';
import { looseCommentsOf, nextOpenAsk, openCountOf, RoundBar } from '@/asks';
import { LeftNote, needsYou, useUntickedWords } from '@/comments';
import { handleLinkClick, openInPlace } from '@/nav';
import type { DesignInForce } from '@/outbox';
import { UnsavedPresses } from '@/outbox';
import { FoldButton } from '@/shell/fold';
import { Keys } from '@/shell/keys';
import { LensMark } from '@/shell/lens-mark';
import { Settings } from '@/shell/settings';
import { UndoLines } from '@/undo';

/** the panel's frame: the design's name, the way between asks and comments, the round's bar and the keys */
export const Panel = (props: PanelProps) => {
  const ask = nextOpenAsk(props.design.asks);
  const { nextComment: comment } = props;
  const worded = useUntickedWords(props.design);

  return (
    <div className = 'flex h-full min-h-0 flex-col'>
      <header className = 'relative z-10 flex items-center gap-2.5 pt-3.5 pr-3.5 pb-3 pl-5.5'>
        <a
          className = 'flex items-center gap-2 rounded-md text-base font-semibold tracking-[-0.01em] transition-colors hover:text-muted-foreground'
          href = '/'
          onClick = { handleLinkClick }>
          <LensMark />
          vellum
        </a>
        <span
          className = '-ml-1 shrink-0 text-sm text-muted-foreground'
          title = 'the mode: questions and comments on a design’s screens'>
          lens
        </span>
        <h1
          className = 'min-w-0 truncate text-sm font-normal text-muted-foreground'
          title = { props.design.title }>
          <a
            className = 'block truncate rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
            href = { designPath(props.design.name) }
            onClick = { handleLinkClick }>
            { props.design.title }
          </a>
        </h1>
        <span className = 'shrink-0 text-xs text-muted-foreground tabular-nums'>
          round { props.design.round }
        </span>
        <Keys shows = { props.shows } />
        <Settings />
        <FoldButton onFold = { props.onFold } />
      </header>
      <nav
        aria-label = 'asks and comments'
        className = 'well mx-3.5 flex gap-1 rounded-xl p-1'>
        <Tab
          count = { openCountOf(props.design.asks) }
          isCurrent = { props.shows === 'asks' }
          isPlace = { ask !== undefined }
          href = {
            ask
              ? askPath(props.design.name, ask)
              : designPath(props.design.name)
          }>
          asks
        </Tab>
        <Tab
          isCurrent = { props.shows === 'comments' }
          isPlace = { comment !== undefined }
          news = { props.design.comments.filter(({ isNew }) => isNew).length }
          count = {
            needsYou(props.design.comments) + looseCommentsOf(props.design)
          }
          href = {
            comment === undefined
              ? commentsPath(props.design.name)
              : commentPath(props.design.name, comment)
          }>
          comments
        </Tab>
      </nav>
      { props.design.brokenReplies.length > 0 ? (
        <p className = 'px-5.5 pt-3 text-sm text-destructive' role = 'alert'>
          a line of what was said cannot be read:{ ' ' }
          { props.design.brokenReplies.join(', ') }
        </p>
      ) : null }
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
        shows = { props.shows }
        worded = { worded }
      />
    </div>
  );
};

/** it opens the first that waits for him there; with none the view stays where he looks. The count is what waits */
const Tab = (props: TabProps) => {
  return (
    <a
      aria-current = { props.isCurrent ? 'page' : undefined }
      href = { props.href }
      className = { cn(
        'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[9px] text-sm font-medium transition-colors outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-ring',
        props.isCurrent ? 'tile text-foreground' : 'text-muted-foreground',
      ) }
      onClick = { props.isPlace ? handleLinkClick : openInPlace }>
      { props.children }
      { props.count > 0 ? (
        <span className = 'min-w-4.5 rounded-full bg-primary px-1.5 text-center text-xs/4.5 font-semibold text-primary-foreground tabular-nums'>
          { props.count }
        </span>
      ) : null }
      { props.news ? (
        <span
          className = 'size-1.5 rounded-full bg-current'
          data-news = { props.news }
          title = { `${ props.news } resolved since you looked` }>
          <span className = 'sr-only'>
            , { props.news } resolved since you looked
          </span>
        </span>
      ) : null }
    </a>
  );
};

interface TabProps {
  children:  string;
  count:     number;
  href:      string;
  isCurrent: boolean;
  /** the link leads to one thing on a screen */
  isPlace:   boolean;
  /** what an agent resolved since he looked: news, and nothing he must do */
  news?:     number;
}

interface PanelProps {
  children:     ReactNode;
  isServerGone: boolean;
  design:       DesignInForce;
  /** the first that waits for his word */
  nextComment:  number | undefined;
  onFold:       () => void;
  shows:        'asks' | 'comments';
  /** the line that is open on a screen right now */
  writingNow:   string | undefined;
}
