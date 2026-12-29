import { useId } from 'react';
import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';
import { CheckIcon, UnplugIcon } from 'lucide-react';

import type { AskView, DesignView } from '../../wire/index.ts';
import { Arrival } from '@/arrival';
import {
  hasChoice,
  isLocked,
  isRepicked,
  isSent,
  openCountOf,
} from '@/asks/ask-order.ts';
import { sendToDesigner } from '@/asks/client.ts';
import { draftKey, isUnticked, useDrafts } from '@/asks/drafts.ts';
import { KeyCaps } from '@/keys';
import { isStopped, unsavedOf, useOutbox } from '@/outbox';
import type { DesignInForce } from '@/outbox';

/**
 * The round goes to the designer in one handover: by itself with the last tick,
 * or now with its button, which leaves the asks not ticked. The bar speaks for
 * this round alone, and never calls something sent while a change still waits.
 */
export const RoundBar = (props: RoundBarProps) => {
  const outbox = useOutbox();
  // the block of what is not saved says it already, right above
  const isTold = unsavedOf(outbox, props.design.name).some(
    (press) => !isStopped(press),
  );
  const drafts = useDrafts();
  const hasWordsLeft =
    props.worded.length > 0 ||
    props.design.asks.some(
      (ask) =>
        !isLocked(ask) &&
        isUnticked(ask, drafts[ draftKey(props.design.name, ask) ]),
    );
  const repicked = repickedOf(props.design);
  const staged = stagedCountOf(props.design) - repicked;
  const comments = props.design.unsentComments;
  const canSend = staged + comments > 0;
  // no tick is left that would send them
  const isLast =
    canSend && openCountOf(props.design.asks) === 0 && !hasWordsLeft;
  // what was sent before is no word on what still waits here
  const isOnItsWay = (isTold || props.design.isSending) && !canSend;
  const onItsWay = isTold ? 'what you did waits to be saved' : 'sending';
  const hasGone =
    !canSend &&
    !isOnItsWay &&
    repicked === 0 &&
    props.design.sent.some(({ round }) => round === props.design.round);
  const isOnlyRepicked = !canSend && repicked > 0;
  // the tick of these sends the round, whatever he typed under them: nothing else is open
  const isLastRepicked =
    openCountOf(props.design.asks) === repicked &&
    !props.design.asks.some(
      (ask) =>
        !(isLocked(ask) || isRepicked(ask)) &&
        isUnticked(ask, drafts[ draftKey(props.design.name, ask) ]),
    );
  // what goes is that he took an answer back, and nothing else
  const isTakeBack =
    comments === 0 && staged > 0 && staged === takenBackOf(props.design);
  const hint = (() => {
    if (isOnlyRepicked)
      return isLastRepicked
        ? 'the designer still has your old answer: the new one goes with its tick'
        : 'the designer still has your old answer: tick the new one, and it goes with the next send';
    if (repicked > 0)
      return 'an answer you changed goes as «taken back» until you tick the new one';
    if (staged === 0) return undefined;
    if (isTakeBack)
      return 'the designer hears that the answer is taken back; a new one goes with its tick';

    return isLast
      ? 'nothing else is open: «send all» sends them'
      : 'they go with the last tick, or now with this button';
  })();
  const name = (() => {
    if (isTakeBack) return 'send «taken back»';
    if (isOnlyRepicked)
      return `tick ${ repicked === 1 ? 'it' : 'them' } ${ isLastRepicked ? 'to send' : 'first' }`;

    return nameOf(staged, comments, isLast || !canSend);
  })();
  const hintId = useId();

  return (
    <div className = 'flex items-center gap-3 px-5.5 pt-3 pb-4 text-sm text-muted-foreground max-md:pb-3'>
      { /* in a narrow window it is one line: who listens is its mark alone */ }
      <div
        className = { cn(
          'flex min-w-0 flex-1 flex-col gap-0.5',
          (!props.isServerGone || isTold) &&
            'max-md:flex-row-reverse max-md:items-center max-md:justify-end max-md:gap-2',
        ) }>
        <output className = 'min-w-0'>
          { props.shows === 'comments' ? (
            <>
              <CommentsStatus
                design = { props.design }
                unsent = { comments }
                onItsWay = { isOnItsWay ? onItsWay : undefined }
              />
              { props.worded.length > 0 ? (
                // a line of its own: «saved» and «sent» right before it are not about these
                <span className = 'block'>
                  not ticked: your words on { props.worded.join(', ') }
                </span>
              ) : null }
            </>
          ) : (
            <>
              <RoundStatus
                design = { props.design }
                worded = { props.worded }
                onItsWay = { isOnItsWay ? onItsWay : undefined }
              />
              { comments > 0 ? (
                <span className = 'tabular-nums'>
                  , { countOf(comments) } not sent
                </span>
              ) : null }
            </>
          ) }
        </output>
        <Listening
          isAwaited = { canSend || props.design.isSending || repicked > 0 }
          isSaved = { props.design.sent.some(({ isPrinted }) => !isPrinted) }
          isServerGone = { props.isServerGone }
          isTold = { isTold }
          // once it is sent, one line says whether it arrived, and who listens is in it
          listens = { hasGone ? undefined : props.design.listens }
        />
      </div>
      <Button
        aria-describedby = { hintId }
        disabled = { !canSend }
        title = { hint }
        variant = 'ghost'
        className = { cn(
          'key h-10 rounded-xl px-4 text-foreground',
          isLast && 'key-lit',
        ) }
        onClick = { () => sendToDesigner(props.design.name) }>
        { hasGone && !hasWordsLeft
          ? sentOrStuck(props.design)
          : isOnItsWay && !isTold
            ? onItsWay
            : name }
      </Button>
      <span className = 'sr-only' id = { hintId }>
        { hint }
      </span>
    </div>
  );
};

/** with nothing left to press, an answer whose pin is gone is still not sent */
const sentOrStuck = ({ stuck }: DesignView) => {
  if (stuck.length === 0) return 'sent';

  return stuck.length === 1 ? 'waits for its pin' : 'wait for their pins';
};

/** «all» only when nothing stays behind */
const nameOf = (staged: number, comments: number, isAll: boolean) => {
  if (staged === 0 && comments > 0) return `send ${ countOf(comments) }`;

  return isAll ? 'send all' : `send ${ staged + comments } now`;
};

/** under the comments the bar speaks of them */
const CommentsStatus = (props: {
  design:   DesignView;
  /** what he sent and the server has not taken yet, in words */
  onItsWay: string | undefined;
  unsent:   number;
}) => {
  const waiting = props.design.comments.filter(
    ({ turn }) => turn === 'dima',
  ).length;
  const staged = stagedCountOf(props.design);
  const takenBack = takenBackOf(props.design);
  const repicked = repickedOf(props.design);
  const ready = staged - takenBack - repicked;
  const last = props.design.sent.findLast(
    ({ round }) => round === props.design.round,
  );
  const isEmpty = props.design.comments.length === 0 && props.unsent === 0;
  if (isEmpty) return <span>no comments yet</span>;

  return (
    <span className = 'tabular-nums'>
      { waiting > 0 ? (
        <>
          <span className = 'font-medium text-foreground'>{ waiting }</span>{ ' ' }
          { waiting === 1 ? 'waits' : 'wait' } for you
        </>
      ) : (
        'none waits for you'
      ) }
      { props.unsent > 0 ? `, ${ props.unsent } not sent` : null }
      { ready > 0
        ? `, ${ ready } ${ ready === 1 ? 'answer' : 'answers' } ready`
        : null }
      { takenBack > 0
        ? `, ${ takenBack } ${ takenBack === 1 ? 'answer' : 'answers' } taken back`
        : null }
      { repicked > 0
        ? `, ${ repicked } ${ repicked === 1 ? 'answer' : 'answers' } changed, not ticked`
        : null }
      { props.onItsWay ? (
        `, ${ props.onItsWay }`
      ) : last && staged === 0 && props.unsent === 0 ? (
        <>
          , <LastSend design = { props.design } last = { last } />
        </>
      ) : null }
      { stuckIn(props.design) }
    </span>
  );
};

const countOf = (comments: number) =>
  `${ comments } ${ comments === 1 ? 'comment' : 'comments' }`;

/** who gets it when he sends; with no server nobody can tell, and that comes first */
const Listening = (props: {
  isServerGone: boolean;
  isTold:       boolean;
  listens:      DesignView[ 'listens' ];
  /** said and not sent */
  isAwaited:    boolean;
  /** sent before, and the designer has yet to get it */
  isSaved:      boolean;
}) => {
  if (props.isServerGone)
    return props.isTold ? null : (
      <p
        className = 'flex gap-2 text-xs text-destructive'
        data-listens = 'gone'
        role = 'alert'>
        <UnplugIcon aria-hidden className = 'mt-0.5 size-3.5 shrink-0' />
        <span>
          vellum's server is gone; any agent's vellum command starts it again.
          <span className = 'max-md:hidden'>
            { ' ' }
            What you press or type is kept here
          </span>
        </span>
      </p>
    );
  if (props.listens === 'yes')
    return (
      <p className = 'flex items-center gap-2 text-xs' data-listens = 'yes'>
        <span aria-hidden className = 'size-2 rounded-full bg-primary' />
        <span className = 'max-md:sr-only'>the designer is listening</span>
      </p>
    );

  return props.listens === 'no' ? (
    <p className = 'flex items-center gap-2 text-xs' data-listens = 'no'>
      <span
        aria-hidden
        className = 'size-2 shrink-0 rounded-full border border-current'
      />
      <span className = 'max-md:sr-only'>
        { props.isSaved
          ? `what you sent ${ props.isAwaited ? 'before is saved, the rest is not sent yet' : 'is saved' }`
          : `nobody listens now${ props.isAwaited ? '; it waits here' : '' }` }
      </span>
    </p>
  ) : null;
};

const RoundStatus = (
  props: Pick<RoundBarProps, 'design' | 'worded'> & {
    onItsWay: string | undefined;
  },
) => {
  const { asks, round, sent, unsent, unsentFromBefore } = props.design;
  const live = asks.filter((ask) => !isLocked(ask));
  const open = openCountOf(asks);
  const waiting = stuckIn(props.design);
  const last = sent.findLast((handover) => handover.round === round);
  if ((last || props.onItsWay) && stagedCountOf(props.design) === 0) {
    return (
      <span>
        { last?.isChange && !props.onItsWay ? 'changed answer ' : null }
        { props.onItsWay ??
          (last ? <LastSend design = { props.design } last = { last } /> : null) }
        { open > 0 ? `, ${ open } still open` : null }
        <Unticked
          asks = { live }
          design = { props.design.name }
          unsent = { unsent }
          worded = { props.worded }
        />
        { waiting }
      </span>
    );
  }
  // the designer has an answer he took back, and has to hear it
  const takenBack = takenBackOf(props.design);
  const repicked = repickedOf(props.design);
  const ready = unsent.length - takenBack - repicked;

  return (
    <span className = 'tabular-nums'>
      <span className = 'font-medium text-foreground'>{ ready }</span> of{ ' ' }
      { live.filter((ask) => !isSent(ask)).length } ready
      { takenBack > 0 ? `, ${ takenBack } taken back, not sent` : null }
      { repicked > 0 ? `, ${ repicked } changed, not ticked` : null }
      <Unticked
        asks = { live }
        design = { props.design.name }
        unsent = { unsent }
        worded = { props.worded }
      />
      { unsentFromBefore > 0
        ? `, ${ unsentFromBefore } from the last round`
        : null }
      { waiting }
    </span>
  );
};

const stuckIn = ({ stuck }: DesignView) =>
  stuck.length > 0
    ? `, ${ stuck.length } ${ stuck.length === 1 ? 'waits for its pin' : 'wait for their pins' }`
    : null;

/** where his last send is: with the designer, or kept for it */
const LastSend = (props: {
  design: DesignView;
  last:   DesignView[ 'sent' ][ number ];
}) => {
  const { design, last } = props;
  const isRead =
    last.isPrinted &&
    design.asks.every((ask) => isLocked(ask) || ask.state !== 'answered');

  return (
    <Arrival
      at = { last.at }
      isMissed = { design.listens === 'no' }
      readAt = { isRead ? (last.printedAt ?? last.at) : undefined }
      to = 'designer'
    />
  );
};

/** what he said and did not tick: it stays here, whatever is sent */
const Unticked = (props: {
  asks:   readonly AskView[];
  design: string;
  worded: readonly string[];
  /** what waits for a send; one he took back is named there */
  unsent: readonly string[];
}) => {
  const drafts = useDrafts();
  const worded = props.asks.filter((ask) =>
    isUnticked(ask, drafts[ draftKey(props.design, ask) ]),
  );
  const picked = props.asks.filter(
    (ask) =>
      ask.state === 'open' &&
      hasChoice(ask) &&
      !worded.includes(ask) &&
      !props.unsent.includes(ask.id),
  ).length;

  return (
    <>
      { picked > 0 ? `, ${ picked } picked, not ticked` : null }
      { worded.length + props.worded.length > 0
        ? `, not ticked: your words on ${ [ ...worded.map((ask) => ask.id), ...props.worded ].join(', ') }`
        : null }
    </>
  );
};

/** the panel's default with no ask open: what is left, or that nothing is */
export const RoundSummary = (props: { design: DesignView }) => {
  const open = openCountOf(props.design.asks);
  const locked = props.design.asks.filter(
    ({ isMoved, state }) => isMoved && state === 'open',
  ).length;
  if (props.design.asks.length === 0)
    return <p>no decisions in this round yet</p>;
  if (open === 0)
    return (
      <p>
        <CheckIcon aria-hidden className = 'mr-1.5 inline size-4' />
        { locked > 0 ? 'yours are all answered' : 'every decision is made' }
        { locked > 0
          ? `, ${ locked } ${ locked === 1 ? 'waits' : 'wait' } for the designer`
          : null }
        { stagedCountOf(props.design) > 0
          ? ': «send all» sends your last changes'
          : null }
      </p>
    );

  return (
    <p>
      { open } open { open === 1 ? 'decision' : 'decisions' }: press{ ' ' }
      <KeyCaps of = 'next' /> to start
      { locked > 0 ? (
        <span className = 'block text-sm font-normal text-muted-foreground'>
          { locked } more { locked === 1 ? 'waits' : 'wait' } for the designer
        </span>
      ) : null }
    </p>
  );
};

interface RoundBarProps {
  /** the comments that ask and hold words of his with no tick */
  worded:       readonly string[];
  isServerGone: boolean;
  design:       DesignInForce;
  shows:        'asks' | 'comments';
}

/** answers the designer has and he took back: it has to hear that */
const takenBackOf = ({ asks, unsent }: DesignView) =>
  asks.filter(
    (ask) =>
      ask.state === 'open' && unsent.includes(ask.id) && !isRepicked(ask),
  ).length;

/** answers the designer has, with another pick of his that waits for its tick */
const repickedOf = ({ asks, unsent }: DesignView) =>
  asks.filter((ask) => unsent.includes(ask.id) && isRepicked(ask)).length;

const stagedCountOf = (design: DesignView) =>
  design.unsent.length + design.unsentFromBefore;
