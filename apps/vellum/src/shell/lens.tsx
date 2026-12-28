import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react';
import { BuildBadge } from '@ui/kit/components/build-badge';
import { ArrowLeftIcon } from 'lucide-react';

import type { CommentView, JobRoute, JobView } from '../../wire/index.ts';
import {
  askIdOf,
  askPath,
  canvasPath,
  commentPath,
  waitsForSend,
} from '../../wire/index.ts';
import {
  AskPanel,
  looseCommentsOf,
  nextOpenAsk,
  openCountOf,
  useJob,
  useSettled,
} from '@/asks';
import {
  CommentPanel,
  lineName,
  needsYou,
  NewLine,
  nextNeedsYou,
  shownComments,
  useWriteComment,
} from '@/comments';
import { isMissing, isUnreachable } from '@/http';
import {
  drawingBefore,
  handleLinkClick,
  isSeenBefore,
  leadOn,
  leaveLine,
} from '@/nav';
import type { JobInForce } from '@/outbox';
import type { Spot } from '@/screen';
import { CommentPointer, useCommentPointer } from '@/shell/comment-pointer';
import { UnfoldButton, useFold } from '@/shell/fold';
import { JobList } from '@/shell/job-list';
import { Leader } from '@/shell/leader';
import { OLD_PAGE, useReadError } from '@/shell/new-build';
import { Panel } from '@/shell/panel';
import { Section } from '@/shell/section';
import { Settings } from '@/shell/settings';
import { setTab, tabTitle } from '@/shell/tab.ts';
import { Surface } from '@/surface';

/** the screens on the left, the asks on the right; the path says which job, and which ask is open */
export const Lens = (props: { target: JobRoute }) => {
  const { target } = props;
  const job = useJob(target.job);
  const isGone = isMissing(job.error);
  const openCount = job.data ? waitingOf(job.data) : 0;
  const why = useReadError(job.error);

  useEffect(() => {
    if (!job.data || isGone) return;
    setTab(tabTitle(job.data.name, openCount), openCount);
  }, [ job.data, isGone, openCount ]);

  if (target.job === '') return <JobList />;
  if (isGone) return <JobList missing = { target.job } />;
  if (job.isPending) return <main aria-busy className = 'lens-desk h-dvh' />;
  if (!job.data)
    return (
      <main className = 'lens-desk grid h-dvh place-items-center p-6'>
        <div
          className = 'slab flex max-w-lg flex-col gap-2 rounded-3xl p-7'
          role = 'alert'>
          <div className = 'flex items-center justify-between gap-3'>
            <h1 className = 'text-xl font-semibold'>
              vellum cannot read the job
            </h1>
            <Settings />
          </div>
          <p className = 'font-mono text-xs wrap-anywhere text-muted-foreground select-all'>
            { why }
          </p>
          { why === OLD_PAGE ? null : (
            <p className = 'text-sm text-muted-foreground'>
              fix the file it names; the page reloads by itself when it changes
            </p>
          ) }
        </div>
      </main>
    );

  return (
    // a job of its own: a line left open is saved in the job it was typed in
    <Job
      key = { job.data.name }
      job = { job.data }
      problem = { job.error }
      target = { target }
    />
  );
};

const Job = (props: JobProps) => {
  const { job, target } = props;
  // said in the panel alone, beside what waits for it
  const isServerGone = isUnreachable(props.problem);
  const why = useReadError(props.problem);
  const askId = askIdOf(target);
  const ask = job.asks.find((candidate) => candidate.id === askId);
  const openComment = target.kind === 'comment' ? target.comment : undefined;
  const comment = job.comments.find(({ number }) => number === openComment);
  const framedFile = ask?.screen ?? comment?.screen;
  const framed =
    target.kind === 'screen'
      ? target.screen
      : job.screens.find((screen) => screen.file === framedFile)?.name;
  const write = useWriteComment(job.name);
  const settled = useSettled(job, askId);
  const pointer = useCommentPointer<Spot>();
  const { spot } = pointer;
  const writingNow = spot && lineName(job.name, 'open', spot.id);
  const [ withResolved, setWithResolved ] = useState(false);

  // a job's bare link leads to the first that waits for him; inside the job the same path is the overview
  const arrive = useEffectEvent(() => {
    // a refresh of the overview stays there
    if (target.kind !== 'overview' || isSeenBefore()) return;
    const firstAsk = nextOpenAsk(job.asks);
    const firstComment = nextNeedsYou(job.comments);
    if (firstAsk) leadOn(askPath(job.name, firstAsk));
    else if (firstComment !== undefined)
      leadOn(commentPath(job.name, firstComment));
  });
  // before anything is drawn: the screens begin at the place it leads to
  const [ isArrived, setIsArrived ] = useState(target.kind !== 'overview');
  useLayoutEffect(() => {
    arrive();
    setIsArrived(true);
  }, []);

  // a screen made of a template tells only once it is drawn whether an element is there
  const [ drawn, setDrawn ] = useState<ReadonlyMap<number, boolean>>(new Map());
  const isMoved = ({ number, place }: CommentView) =>
    place.is === 'moved' ||
    (place.is === 'unsure' && drawn.get(number) === false);
  const place = (() => {
    if (openComment !== undefined) return `comment-${ openComment }`;

    return askId ?? framed ?? 'overview';
  })();
  const { isFolded, toggle } = useFold(place);
  const [ before ] = useState(() => drawingBefore(job.name));

  return (
    <main className = 'lens-desk relative flex h-dvh min-h-0 overflow-clip max-md:flex-col'>
      <div className = '@container relative min-w-0 flex-1 max-md:min-h-0'>
        { props.problem && !isServerGone ? (
          <p
            className = 'slab absolute top-12 left-1/2 z-10 w-max max-w-[70%] -translate-x-1/2 rounded-xl px-3.5 py-2.5 text-sm'
            role = 'alert'>
            <span className = 'font-medium'>showing the last good version</span>{ ' ' }
            <span className = 'text-muted-foreground'>{ why }</span>
          </p>
        ) : null }
        <Section name = 'surface'>
          { isArrived ? (
            <Surface
              comments = { shownComments(job.comments, openComment, withResolved) }
              framed = { framed }
              isPointing = { pointer.isPointing }
              job = { job.name }
              openComment = { openComment }
              place = { place }
              screenFiles = { job.screenFiles }
              screens = { job.screens }
              title = { job.title }
              line = {
                spot && {
                  ...spot,
                  node: (
                    <NewLine
                      key = { spot.id }
                      id = { spot.id }
                      job = { job.name }
                      to = {{ address: spot.address, screen: spot.screen }}
                      write = { write }
                      onClose = { () => pointer.leave(spot.id) }
                    />
                  ),
                }
              }
              pin = {
                ask && !ask.isMoved
                  ? { screen: ask.screen, id: ask.id }
                  : undefined
              }
              onDrawn = { (some) =>
                setDrawn((before) => new Map([ ...before, ...some ]))
              }
              onPress = { leaveLine }
              onSpot = { pointer.point }
            />
          ) : null }
        </Section>
        <div className = 'absolute top-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-2 @3xl:max-w-[calc(100%-29rem)]'>
          { before ? (
            <a
              // in a narrow window it stands under «comment», which has the same corner
              className = 'slab flex h-11 max-w-full items-center gap-2 rounded-2xl px-4 text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring @max-3xl:mt-13'
              href = { canvasPath(before.canvas, before.part) }
              title = { `back to ${ before.canvas }` }
              onClick = { handleLinkClick }>
              <ArrowLeftIcon aria-hidden className = 'size-4 shrink-0' />
              <span className = 'truncate'>back to { before.canvas }</span>
              { before.comments > 0 ? (
                <span className = 'shrink-0 font-normal text-muted-foreground'>
                  { before.comments }{ ' ' }
                  { before.comments === 1 ? 'comment' : 'comments' } there
                </span>
              ) : null }
            </a>
          ) : null }
          <div className = 'slab rounded-xl px-1 empty:hidden'>
            <BuildBadge placement = 'inline' />
          </div>
        </div>
        <CommentPointer pointer = { pointer }>
          { isFolded ? (
            <UnfoldButton count = { waitingOf(job) } onUnfold = { toggle } />
          ) : null }
        </CommentPointer>
      </div>
      { isFolded ? null : (
        <aside className = 'slab relative z-20 m-3 flex w-[384px] shrink-0 flex-col overflow-hidden rounded-3xl max-md:m-0 max-md:h-[72dvh] max-md:w-full max-md:rounded-b-none'>
          <Section name = 'panel'>
            <Panel
              isServerGone = { isServerGone }
              job = { job }
              writingNow = { writingNow }
              // one he answered just now waits for him no more, also before the server heard
              nextComment = {
                nextNeedsYou(job.comments) ??
                // nothing else will send these, so they wait for his press
                (looseCommentsOf(job) > 0
                  ? job.comments.find(waitsForSend)?.number
                  : undefined)
              }
              shows = {
                target.kind === 'comment' || target.kind === 'comments'
                  ? 'comments'
                  : 'asks'
              }
              onFold = { toggle }>
              { target.kind === 'comment' || target.kind === 'comments' ? (
                <CommentPanel
                  isMoved = { isMoved }
                  job = { job }
                  openComment = { openComment }
                  withResolved = { withResolved }
                  write = { write }
                  writingNow = { writingNow }
                  onShowResolved = { setWithResolved }
                />
              ) : (
                <AskPanel job = { job } settled = { settled } target = { target } />
              ) }
            </Panel>
          </Section>
        </aside>
      ) }
      <Leader key = { String(isFolded) } place = { place } />
    </main>
  );
};

interface JobProps {
  job:     JobInForce;
  /** the job could not be read just now, and this is the last good one */
  problem: Error | null;
  target:  JobRoute;
}

/** all in a job that waits for him */
const waitingOf = (job: JobView) =>
  openCountOf(job.asks) + needsYou(job.comments) + looseCommentsOf(job);
