import { useId } from 'react';
import { Button } from '@ui/kit/components/button';

import type { BlueprintView } from '../../wire/index.ts';
import { Arrival } from '@/arrival';
import type { CommentHome, useWriteComment } from '@/comments';
import { CommentPanel, needsYou, useUntickedWords } from '@/comments';
import { pressSend, UnsavedPresses, WAKE } from '@/outbox';
import { FoldButton } from '@/shell/fold';
import { UndoLines } from '@/undo';

/** what is said on a blueprint, beside it: the same list and the same turns as on a design's screens, with no asks and no round */
export const BlueprintPanel = (props: BlueprintPanelProps) => {
  const { home } = props;

  return (
    <div className = 'flex h-full min-h-0 flex-col'>
      <header className = 'flex items-center justify-between pt-3.5 pr-3.5 pb-1 pl-5.5'>
        <h2 className = 'text-base font-semibold tracking-[-0.01em]'>comments</h2>
        <FoldButton onFold = { props.onFold } />
      </header>
      <CommentPanel
        design = { home }
        isMoved = { ({ place }) => place.is === 'moved' }
        openComment = { props.openComment }
        withResolved = { props.withResolved }
        write = { props.write }
        writingNow = { props.writingNow }
        onShowResolved = { props.onShowResolved }
      />
      <UndoLines />
      <UnsavedPresses
        isBesideDrawing
        design = { home.name }
        isServerGone = { props.isServerGone }
      />
      <CallBar
        arrival = { props.arrival }
        home = { home }
        isServerGone = { props.isServerGone }
        listens = { props.listens }
        unsent = { props.unsent }
        unsentDrawn = { props.unsentDrawn }
      />
    </div>
  );
};

/** any agent may read a comment at once; the button wakes the one that waits, with all that is new */
const CallBar = (
  props: Pick<
    BlueprintPanelProps,
    'arrival' | 'home' | 'isServerGone' | 'listens' | 'unsent' | 'unsentDrawn'
  >,
) => {
  const { comments, name } = props.home;
  const waiting = needsYou(comments);
  const worded = useUntickedWords(props.home);
  const hintId = useId();
  const hint =
    'wakes the agent that listens, with all you said and drew since the last call; any agent can read it without';

  const arrivedJSX = (() => {
    const { arrival } = props;
    if (arrival?.is === 'new') {
      const { comments: said, drawn = 0 } = arrival;
      const news = [
        ...(drawn > 0
          ? [ `${ drawn } ${ drawn === 1 ? 'part' : 'parts' } drawn or changed` ]
          : []),
        ...(said > 0 ? [ `${ said }${ drawn > 0 ? ' said' : '' }` ] : []),
      ].join(', ');

      return `${ news } new, any agent can read ${ said + drawn === 1 ? 'it' : 'them' }${ props.listens === 'yes' ? ', and one listens now' : '' }`;
    }
    if (arrival)
      return (
        <Arrival
          at = { arrival.at }
          isMissed = { props.listens === 'no' }
          readAt = { arrival.is === 'read' ? arrival.at : undefined }
          to = 'agent'
        />
      );
    if (props.listens === 'unknown') return null;

    return props.listens === 'yes'
      ? 'an agent is listening'
      : 'nobody listens now';
  })();

  return (
    <div className = 'flex items-center gap-3 px-5.5 pt-3 pb-4 text-sm text-muted-foreground max-md:pb-3'>
      <div className = 'flex min-w-0 flex-1 flex-col gap-0.5'>
        <output className = 'flex flex-col gap-0.5 tabular-nums'>
          <span>
            { waiting > 0 ? (
              <>
                <span className = 'font-medium text-foreground'>{ waiting }</span>{ ' ' }
                { waiting === 1 ? 'waits' : 'wait' } for you
              </>
            ) : comments.length > 0 ? (
              'none waits for you'
            ) : (
              'no comments yet'
            ) }
          </span>
          { worded.length > 0 ? (
            <span>not ticked: your words on { worded.join(', ') }</span>
          ) : null }
          { props.isServerGone || arrivedJSX === null ? null : (
            <span className = 'flex gap-2 text-xs' data-listens = { props.listens }>
              <span
                aria-hidden
                className = {
                  props.listens === 'yes'
                    ? 'mt-1 size-2 shrink-0 rounded-full bg-primary'
                    : 'mt-1 size-2 shrink-0 rounded-full border border-current'
                }
              />
              <span>{ arrivedJSX }</span>
            </span>
          ) }
        </output>
      </div>
      <Button
        aria-describedby = { hintId }
        className = 'key h-10 rounded-xl px-4 text-foreground'
        disabled = { props.unsent === 0 && !props.unsentDrawn }
        title = { hint }
        variant = 'ghost'
        onClick = { () => pressSend(name, WAKE) }>
        { WAKE }
      </Button>
      <span className = 'sr-only' id = { hintId }>
        { hint }
      </span>
    </div>
  );
};

interface BlueprintPanelProps extends Pick<
  BlueprintView,
  'arrival' | 'listens' | 'unsent' | 'unsentDrawn'
> {
  home:           CommentHome;
  isServerGone:   boolean;
  onFold:         () => void;
  onShowResolved: (shows: boolean) => void;
  openComment:    number | undefined;
  withResolved:   boolean;
  write:          ReturnType<typeof useWriteComment>;
  /** the line that is open on the drawing right now */
  writingNow:     string | undefined;
}
