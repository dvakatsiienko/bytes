import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react';
import { BuildBadge } from '@ui/kit/components/build-badge';
import { ArrowLeftIcon } from 'lucide-react';

import type { CommentView, DesignRoute, DesignView } from '../../wire/index.ts';
import {
  blueprintPath,
  commentPath,
  commentsPath,
  decisionIdOf,
  decisionPath,
  designPath,
} from '../../wire/index.ts';
import {
  CommentPanel,
  firstNeedsYou,
  lineName,
  needsYou,
  NewLine,
  nextNeedsYou,
  shownComments,
  useWriteComment,
} from '@/comments';
import {
  DecisionPanel,
  nextOpenDecision,
  openCountOf,
  useDesign,
  useSettled,
} from '@/decisions';
import { isMissing, isUnreachable, useFirstRead } from '@/http';
import { useKeys } from '@/keys';
import {
  drawingBefore,
  handleLinkClick,
  isSeenBefore,
  leadOn,
  leaveLine,
  openTab,
} from '@/nav';
import type { DesignInForce } from '@/outbox';
import type { Spot } from '@/screen';
import {
  CommentPointer,
  useCommentPointer,
  useNumbers,
} from '@/shell/comment-pointer';
import { DesignList } from '@/shell/design-list';
import { UnfoldButton, useFold } from '@/shell/fold';
import { Head } from '@/shell/head';
import { Leader } from '@/shell/leader';
import { useReadError } from '@/shell/new-build';
import { Panel } from '@/shell/panel';
import { Section } from '@/shell/section';
import { setTab, tabTitle } from '@/shell/tab.ts';
import { useTie } from '@/shell/tie.ts';
import { Surface } from '@/surface';

/** the screens on the left, the decisions on the right; the path says which design, and which decision is open */
export const Lens = (props: { target: DesignRoute }) => {
  const { target } = props;
  const design = useDesign(target.design);
  const { error, isPending } = useFirstRead(target.design, design);
  const isGone = isMissing(error);
  const openCount = design.data ? waitingOf(design.data) : 0;
  const why = useReadError(error);

  useEffect(() => {
    if (!design.data || isGone) return;
    setTab(tabTitle(design.data.name, openCount), openCount);
  }, [ design.data, isGone, openCount ]);

  if (target.design === '') return <DesignList />;
  if (isGone) return <DesignList missing = { target.design } />;
  if (isPending)
    return (
      <main aria-busy className = 'lens-desk h-dvh'>
        { /* its title is not known yet */ }
        <Head keys = 'list' mode = 'designs' />
      </main>
    );
  if (!design.data)
    return (
      <main className = 'lens-desk @container relative grid h-dvh place-items-center p-6'>
        <Head
          keys = 'list'
          mode = 'designs'
          open = {{ name: target.design, path: designPath(target.design) }}
        />
        <div
          className = 'slab flex max-w-lg flex-col gap-2 rounded-3xl p-7'
          role = 'alert'>
          <h2 className = 'text-xl font-semibold'>
            vellum cannot read the design
          </h2>
          <p className = 'font-mono text-xs wrap-anywhere text-muted-foreground select-all'>
            { why }
          </p>
        </div>
      </main>
    );

  return (
    // a design of its own: a line left open is saved in the design it was typed in
    <Design
      key = { design.data.name }
      design = { design.data }
      problem = { error }
      target = { target }
    />
  );
};

const Design = (props: DesignProps) => {
  const { design, target } = props;
  // said in the panel alone, beside what waits for it
  const isServerGone = isUnreachable(props.problem);
  const why = useReadError(props.problem);
  const decisionId = decisionIdOf(target, design.decisions);
  const decision = design.decisions.find(
    (candidate) => candidate.id === decisionId,
  );
  const openComment = target.kind === 'comment' ? target.comment : undefined;
  const shows =
    target.kind === 'comment' || target.kind === 'comments'
      ? 'comments'
      : 'decisions';
  const comment = design.comments.find(({ number }) => number === openComment);
  const framedFile = decision?.screen ?? comment?.screen;
  const framed =
    target.kind === 'screen'
      ? target.screen
      : design.screens.find((screen) => screen.file === framedFile)?.name;
  const write = useWriteComment(design.name);
  const settled = useSettled(design, decisionId);
  const pointer = useCommentPointer<Spot>();
  const tie = useTie(openComment);
  const all = useNumbers(design.comments.length);
  const { spot } = pointer;
  const writingNow = spot && lineName(design.name, 'open', spot.id);
  const [ withResolved, setWithResolved ] = useState(false);

  // a design's bare link leads to the first that waits for him; inside the design the same path is the overview
  const arrive = useEffectEvent(() => {
    // a refresh of the overview stays there
    if (target.kind !== 'overview' || isSeenBefore()) return;
    const firstDecision = nextOpenDecision(design.decisions);
    const firstComment = firstNeedsYou(design.comments)?.number;
    if (firstDecision) leadOn(decisionPath(design.name, firstDecision));
    else if (firstComment !== undefined)
      leadOn(commentPath(design.name, firstComment));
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

    return decisionId ?? framed ?? 'overview';
  })();
  const { isFolded, toggle, unfold } = useFold(place);
  const nextDecision = nextOpenDecision(design.decisions);
  // one he answered just now waits for him no more, also before the server heard
  const nextComment = nextNeedsYou(design.comments);
  // each opens the first that waits for him there; with none the view stays where he looks
  const tabs = {
    comments: {
      isPlace: nextComment !== undefined,
      path:
        nextComment === undefined
          ? commentsPath(design.name)
          : commentPath(design.name, nextComment),
    },
    decisions: {
      isPlace: nextDecision !== undefined,
      path:    nextDecision
        ? decisionPath(design.name, nextDecision)
        : designPath(design.name),
    },
  };
  const nextPath = (() => {
    if (shows === 'decisions') {
      const next =
        nextOpenDecision(design.decisions, decisionId) ?? nextDecision;

      return next ? decisionPath(design.name, next) : designPath(design.name);
    }
    const next = nextNeedsYou(design.comments, openComment) ?? nextComment;

    return next === undefined
      ? commentsPath(design.name)
      : commentPath(design.name, next);
  })();
  useKeys('tabs', {
    does: {
      openComments: () => {
        unfold();
        openTab(tabs.comments);
      },
      openDecisions: () => {
        unfold();
        openTab(tabs.decisions);
      },
    },
    is: { hasDecisions: true },
  });
  const [ before ] = useState(() => drawingBefore(design.name));

  return (
    <main
      ref = { tie.rootRef }
      className = 'lens-desk relative flex h-dvh min-h-0 overflow-clip max-md:flex-col'>
      <div className = '@container relative min-w-0 flex-1 max-md:min-h-0'>
        <Section name = 'surface'>
          { isArrived ? (
            <Surface
              design = { design.name }
              framed = { framed }
              hasNumbers = { all.isOn }
              isPointing = { pointer.isPointing }
              isTied = { tie.isOn }
              openComment = { openComment }
              place = { place }
              screenFiles = { design.screenFiles }
              screens = { design.screens }
              title = { design.title }
              comments = { shownComments(
                design.comments,
                openComment,
                withResolved,
              ) }
              line = {
                spot && {
                  ...spot,
                  node: (
                    <NewLine
                      key = { spot.id }
                      design = { design.name }
                      id = { spot.id }
                      to = {{ address: spot.address, screen: spot.screen }}
                      write = { write }
                      onClose = { () => pointer.leave(spot.id) }
                    />
                  ),
                }
              }
              pin = {
                decision && !decision.isMoved
                  ? { screen: decision.screen, id: decision.pin ?? decision.id }
                  : undefined
              }
              onDrawn = { (some) =>
                setDrawn((before) => new Map([ ...before, ...some ]))
              }
              onPress = { leaveLine }
              onSpot = { pointer.point }
              // with the panel away the press on its number brings that back first
              onTie = { isFolded ? undefined : tie.toggle }
            />
          ) : null }
        </Section>
        <Head
          isPanelAway = { isFolded }
          keys = { shows }
          mode = 'designs'
          open = {{
            name:  design.title,
            path:  designPath(design.name),
            round: design.round,
          }}
        />
        <div className = 'absolute top-18 left-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-2 @5xl:max-w-[calc(100%-29rem)]'>
          { before ? (
            <a
              className = 'slab flex h-11 max-w-full items-center gap-2 rounded-2xl px-4 text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'
              href = { blueprintPath(before.blueprint, before.part) }
              title = { `back to ${ before.blueprint }` }
              onClick = { handleLinkClick }>
              <ArrowLeftIcon aria-hidden className = 'size-4 shrink-0' />
              <span className = 'truncate'>back to { before.blueprint }</span>
              { before.comments > 0 ? (
                <span className = 'shrink-0 font-normal text-muted-foreground'>
                  { before.comments }{ ' ' }
                  { before.comments === 1 ? 'comment' : 'comments' } there
                </span>
              ) : null }
            </a>
          ) : null }
          { props.problem && !isServerGone ? (
            <p
              className = 'slab max-w-full rounded-xl px-3.5 py-2.5 text-sm'
              role = 'alert'>
              <span className = 'font-medium'>showing the last good version</span>{ ' ' }
              <span className = 'text-muted-foreground'>{ why }</span>
            </p>
          ) : null }
          <div className = 'slab rounded-xl px-1 empty:hidden'>
            <BuildBadge placement = 'inline' />
          </div>
        </div>
        <CommentPointer
          all = { all }
          // over the map, where both have no room side by side
          className = '@max-5xl:top-auto @max-5xl:bottom-3 md:@max-2xl:bottom-39'
          pointer = { pointer }>
          { isFolded ? (
            <UnfoldButton count = { waitingOf(design) } onUnfold = { toggle } />
          ) : null }
        </CommentPointer>
      </div>
      { isFolded ? null : (
        <aside className = 'slab relative z-20 m-3 flex w-[384px] shrink-0 flex-col overflow-hidden rounded-3xl max-md:m-0 max-md:h-[72dvh] max-md:w-full max-md:rounded-b-none'>
          <Section name = 'panel'>
            <Panel
              design = { design }
              isServerGone = { isServerGone }
              nextPath = { nextPath }
              shows = { shows }
              tabs = { tabs }
              writingNow = { writingNow }
              onFold = { toggle }>
              { shows === 'comments' ? (
                <CommentPanel
                  design = { design }
                  isMoved = { isMoved }
                  openComment = { openComment }
                  tie = { tie }
                  withResolved = { withResolved }
                  write = { write }
                  writingNow = { writingNow }
                  onShowResolved = { setWithResolved }
                />
              ) : (
                <DecisionPanel
                  design = { design }
                  settled = { settled }
                  target = { target }
                />
              ) }
            </Panel>
          </Section>
        </aside>
      ) }
      { openComment === undefined || tie.isOn ? (
        <Leader
          key = { String(isFolded) }
          hasEdges = { openComment !== undefined }
          place = { place }
        />
      ) : null }
    </main>
  );
};

interface DesignProps {
  design:  DesignInForce;
  /** the design could not be read just now, and this is the last good one */
  problem: Error | null;
  target:  DesignRoute;
}

/** all in a design that waits for him */
const waitingOf = (design: DesignView) =>
  openCountOf(design.decisions) + needsYou(design.comments);
