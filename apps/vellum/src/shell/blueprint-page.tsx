import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';

import type { BlueprintView, Near } from '../../wire/index.ts';
import {
  blueprintHome,
  blueprintPath,
  blueprintsPath,
  nearTo,
  pictureIn,
  spokenPlace,
  spotNow,
} from '../../wire/index.ts';
import type { DrawingDoor, Pointed } from '@/blueprint';
import { Drawing, useBlueprint } from '@/blueprint';
import type { CommentHome } from '@/comments';
import {
  isTypedHere,
  lineName,
  needsYou,
  NewLine,
  shownComments,
  useLeftLines,
  useWriteComment,
} from '@/comments';
import { isMissing, isUnreachable } from '@/http';
import type { Mode } from '@/keys';
import { forgetDrawing, handleLinkClick, leadOn } from '@/nav';
import type { Press } from '@/outbox';
import {
  isRefusedWords,
  isStep,
  isStopped,
  LEAVE_OPEN,
  partsEdited,
  stepKeysOf,
  throwAway,
  unsavedOf,
  useOutbox,
} from '@/outbox';
import { aboutIn, AboutPart } from '@/shell/about-part';
import { BlueprintList } from '@/shell/blueprint-list';
import { BlueprintPanel } from '@/shell/blueprint-panel';
import { CommentPointer, useCommentPointer } from '@/shell/comment-pointer';
import { UnfoldButton, useFold } from '@/shell/fold';
import { Keys } from '@/shell/keys';
import { LensMark } from '@/shell/lens-mark';
import { useReadError } from '@/shell/new-build';
import { errorText, Section } from '@/shell/section';
import { Settings } from '@/shell/settings';
import { setTab, tabTitle } from '@/shell/tab.ts';
import { FoldedToolbar, Toolbar } from '@/shell/toolbar';

/** one drawing over the whole window; the path says which, and which of its parts is selected */
export const BlueprintPage = (props: BlueprintPageProps) => {
  const blueprint = useBlueprint(props.name);
  const { data: view, error } = blueprint;
  const isMade = view !== undefined;
  const waiting = needsYou(view?.comments ?? []);
  // he is back, so the lens has no way back to say
  useEffect(() => forgetDrawing(), []);
  // the list that stood here while there was none gave the tab its own name
  useEffect(
    () => setTab(tabTitle(props.name, waiting), waiting),
    [ isMade, props.name, waiting ],
  );

  if (blueprint.isPending)
    return <main aria-busy className = 'lens-desk h-dvh' />;
  // one that was drawn a moment ago stays, and what became of it is said over it
  if (!view && isMissing(error))
    return <BlueprintList missing = { errorText(error) } />;
  const parts = view?.parts;
  const picture = pictureIn(location.search);
  if (picture && parts)
    return (
      <main className = 'lens-desk relative h-dvh overflow-clip'>
        <Drawing
          drawing = { view.drawing }
          name = { props.name }
          parts = { parts }
          picture = { picture }
        />
      </main>
    );

  return <Desk { ...props } error = { error } view = { view } />;
};

/** the drawing with all that is said on it: the marks and the line on it, the list beside it once it is asked for */
const Desk = (props: DeskProps) => {
  const { error, openComment, view } = props;
  const parts = view?.parts;
  const home = useMemo(
    (): CommentHome => ({
      asks:           [],
      screens:        [],
      brokenComments: view?.brokenComments ?? [],
      comments:       view?.comments ?? [],
      name:           blueprintHome(props.name),
      round:          0,
    }),
    [ props.name, view?.brokenComments, view?.comments ],
  );
  const write = useWriteComment(home.name);
  const pointer = useCommentPointer<
    Pointed & {
      drawing: number;
      near:    Near | undefined;
      said:    string | undefined;
    }
  >(Object.keys(parts ?? {}).length > 0);
  const { spot } = pointer;
  const partsNow = useMemo(() => new Map(Object.entries(parts ?? {})), [ parts ]);
  /** what he writes on, where it is by now */
  const pointedNow = spot && spotNow(partsNow, spot.spot, spot.near);
  const [ tool, setTool ] = useState<Mode>();
  // one of the two is in his hand
  if (tool && pointer.isPointing) setTool(undefined);
  const pickTool = (next: Mode | undefined) => {
    pointer.end();
    setTool(next);
  };
  const drawingRef = useRef<DrawingDoor>(null);
  const pressTool = (next: Mode | undefined) => {
    // with the drawing broken the tool goes all the same
    if (next || !drawingRef.current) pickTool(next);
    else drawingRef.current.select();
  };
  const about = aboutIn(parts, props.selected);
  const writingNow = spot && lineName(home.name, 'open', spot.id);
  const [ withResolved, setWithResolved ] = useState(false);
  const shown = useMemo(
    () => shownComments(home.comments, openComment, withResolved),
    [ home, openComment, withResolved ],
  );

  // what is typed or pressed and not saved is said in the list alone, so that comes by itself
  const left = useLeftLines(home, [ writingNow ]).map(([ line ]) => line);
  // a line that comes later is one another tab writes in right now
  const [ leftBefore ] = useState(left);
  const isLeft = left.some(
    (line) => leftBefore.includes(line) || isTypedHere(line),
  );
  const outbox = useOutbox();
  const unsaved = useMemo(
    () => unsavedOf(outbox, home.name),
    [ home.name, outbox ],
  );
  const edits = useMemo(
    () => unsaved.filter(({ call }) => call === 'edit'),
    [ unsaved ],
  );
  const coming = view?.coming;
  const editedParts = useMemo(
    () =>
      new Set([
        ...partsEdited(edits),
        ...(edits.length > 0 ? (coming ?? []) : []),
      ]),
    [ coming, edits ],
  );
  // one that is on its way can be taken back too, and ends what could be done again
  const isNewOnItsWay = edits.some(
    (press) => press.refused === undefined && !isStep(press),
  );
  const steps = {
    redo: view?.steps.redo === true && !isNewOnItsWay,
    undo: view?.steps.undo === true || isNewOnItsWay,
  };
  // the list says nothing of his edits, so it need not come for them
  const isUnsaved = unsaved.length > edits.length;
  const isHeld = isUnsaved || (isLeft && openComment === undefined);
  const { isFolded, toggle, unfold } = useFold(
    props.isInComments ? `comment-${ openComment ?? 'list' }` : undefined,
    !props.isInComments && !isHeld,
    () => {
      if (props.isInComments) leadOn(blueprintPath(props.name));
    },
  );
  const [ wasHeld, setWasHeld ] = useState(isHeld);
  if (wasHeld !== isHeld) {
    setWasHeld(isHeld);
    if (isHeld) unfold();
  }

  return (
    <main className = 'lens-desk relative flex h-dvh min-h-0 overflow-clip max-md:flex-col'>
      <div className = '@container relative min-w-0 flex-1 max-md:min-h-0'>
        <header className = 'slab absolute top-3 left-3 z-20 flex h-12 max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-2xl pr-2 pl-3.5'>
          <a
            aria-label = 'vellum, all designs'
            className = 'rounded-md transition-colors hover:text-muted-foreground'
            href = '/'
            title = 'all designs'
            onClick = { handleLinkClick }>
            <LensMark />
          </a>
          <h1 className = 'min-w-0 text-base font-semibold tracking-[-0.01em]'>
            <a
              className = 'block truncate rounded-sm px-1 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
              href = { blueprintPath(props.name) }
              title = { props.name }
              onClick = { handleLinkClick }>
              { props.name }
            </a>
          </h1>
          { view ? (
            <span className = 'shrink-0 text-sm text-muted-foreground'>
              in { view.repo }
            </span>
          ) : null }
          <a
            className = 'shrink-0 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'
            href = { blueprintsPath }
            onClick = { handleLinkClick }>
            all blueprints
          </a>
          <Keys shows = 'blueprint' />
          <Settings />
        </header>
        <CommentPointer
          className = '@max-2xl:top-auto @max-2xl:bottom-6 @max-2xl:z-20 @max-2xl:max-w-[45%] @max-2xl:flex-col @max-2xl:items-end'
          classOfButton = '@2xl:hidden'
          pointer = { pointer }>
          { parts ? (
            <FoldedToolbar pointer = { pointer } tool = { tool } onTool = { pressTool } />
          ) : null }
          { isFolded ? (
            <UnfoldButton count = { needsYou(home.comments) } onUnfold = { toggle }>
              list
            </UnfoldButton>
          ) : null }
        </CommentPointer>
        { parts ? (
          <Toolbar pointer = { pointer } tool = { tool } onTool = { pressTool } />
        ) : null }
        { parts ? (
          <Section name = 'drawing'>
            <Drawing
              ref = { drawingRef }
              added = { view.added }
              coming = { coming }
              copied = { view.copied }
              drawing = { view.drawing }
              given = { view.given }
              isCovered = { about !== undefined && isFolded }
              name = { props.name }
              parts = { parts }
              selected = { props.selected }
              steps = { steps }
              talk = {{ comments: shown, openComment }}
              tool = { tool }
              unsaved = { editedParts }
              line = {
                spot &&
                pointedNow && {
                  ...spot,
                  spot: pointedNow,
                  node: (
                    <NewLine
                      key = { spot.id }
                      design = { home.name }
                      id = { spot.id }
                      write = { write }
                      to = {{
                        called:  spokenPlace(partsNow, pointedNow),
                        drawing: spot.drawing,
                        near:    spot.near,
                        said:    spot.said,
                        spot:    spot.spot,
                      }}
                      onClose = { () => pointer.leave(spot.id) }
                    />
                  ),
                }
              }
              onPoint = {
                pointer.isPointing
                  ? (pointed) =>
                      // the one he looks at: another can take its name before he is done
                      pointer.point({
                        ...pointed,
                        drawing: view?.drawing ?? 0,
                        near:
                          'at' in pointed.spot
                            ? nearTo(
                                // a number that is not given yet may be another's
                                new Map(
                                  [ ...partsNow ].filter(
                                    ([ id ]) => !coming?.includes(id),
                                  ),
                                ),
                                pointed.spot,
                              )
                            : undefined,
                        said:
                          'part' in pointed.spot
                            ? (parts[ pointed.spot.part ]?.text ?? '')
                            : undefined,
                      })
                  : undefined
              }
              onTool = { pickTool }
            />
          </Section>
        ) : null }
        <Notices
          edits = { edits }
          error = { error }
          isBesideCard = { about !== undefined && isFolded }
          selected = { props.selected }
          view = { view }
        />
      </div>
      {
        // while he points and writes a comment, what he says may stand here
        about && isFolded && !spot && !pointer.isPointing ? (
          // over the drawing, so nothing moves as he walks from part to part
          <aside
            data-about
            className = 'slab absolute top-18 right-3 z-10 flex max-h-[calc(100dvh-10rem)] w-80 flex-col overflow-hidden rounded-3xl max-md:inset-x-3 max-md:top-auto max-md:bottom-41 max-md:max-h-[32dvh] max-md:w-auto'>
            <AboutPart key = { props.selected } name = { props.name } part = { about } />
          </aside>
        ) : null
      }
      { isFolded ? null : (
        <aside className = 'slab relative z-20 m-3 flex w-[384px] shrink-0 flex-col overflow-hidden rounded-3xl max-md:m-0 max-md:h-[56dvh] max-md:w-full max-md:rounded-b-none'>
          { about ? (
            <div className = 'flex max-h-[45%] shrink-0 flex-col border-b'>
              <AboutPart key = { props.selected } name = { props.name } part = { about } />
            </div>
          ) : null }
          <Section name = 'comments'>
            <BlueprintPanel
              arrival = { view?.arrival }
              home = { home }
              isServerGone = { isUnreachable(error) }
              listens = { view?.listens ?? 'unknown' }
              openComment = { openComment }
              unsent = { view?.unsent ?? 0 }
              unsentDrawn = { view?.unsentDrawn ?? 0 }
              withResolved = { withResolved }
              write = { write }
              writingNow = { writingNow }
              onFold = { toggle }
              onShowResolved = { setWithResolved }
            />
          </Section>
        </aside>
      ) }
    </main>
  );
};

/** what is wrong with what he looks at, over the drawing; nothing when all is well */
const Notices = (props: NoticesProps) => {
  const { error, selected, view } = props;
  const { isKept } = useOutbox();
  const readError = useReadError(error);
  const why = error ? readError : view?.why;
  const isLost =
    selected !== undefined && view?.parts && !(selected in view.parts);
  const loose = view?.loose ?? [];
  const waiting = props.edits.filter((press) => !isStopped(press));
  const [ steps = [], refused = [] ] = [ true, false ].map((isBack) =>
    props.edits.filter(
      (press) => press.refused !== undefined && isStep(press) === isBack,
    ),
  );
  const nor = ({ place }: Press) => {
    const keys = stepKeysOf(
      props.edits.filter(({ behind }) => behind === place),
    );

    return keys && `, nor the ${ keys } after it`;
  };
  // that nothing is left to take back is read once and needs no answer
  const lastStep = steps.at(-1);

  return (
    <output
      data-notices
      className = { cn(
        'pointer-events-none absolute inset-x-3 top-18 z-10 flex flex-col items-center gap-2 *:pointer-events-auto *:max-w-xl',
        props.isBesideCard && 'md:right-86',
      ) }>
      { why ? (
        <Notice
          says = {
            !view?.parts
              ? 'nothing to show'
              : error || view.isLast
                ? 'showing the last good drawing'
                : 'no edit goes in'
          }
          why = {
            isUnreachable(error)
              ? 'the local server does not answer; the page goes on by itself when it is back'
              : why
          }
        />
      ) : null }
      { waiting.length > 0 ? (
        <Notice
          says = {
            waiting.length === 1
              ? 'your last change is not saved yet'
              : `your last ${ waiting.length } changes are not saved yet`
          }
          why = {
            isKept
              ? 'kept, and it goes by itself once that is over'
              : `${ LEAVE_OPEN }: it goes once that is over`
          }
        />
      ) : null }
      { refused.map((press) => {
        return isRefusedWords(press) ? (
          <Notice
            key = { press.place }
            says = { `not saved yet: ${ press.says }` }
            why = {
              isKept
                ? 'its words are kept, and open again once you are done here'
                : `${ LEAVE_OPEN }: its words open again once you are done here`
            }
          />
        ) : (
          <Notice
            key = { press.place }
            says = { `not done: ${ press.says }${ nor(press) }` }
            why = { press.refused ?? '' }
            onClose = { () => throwAway(press) }
          />
        );
      }) }
      { lastStep ? (
        <Notice
          key = { lastStep.place }
          says = { `${ lastStep.says }${ nor(lastStep) }:` }
          why = { lastStep.refused ?? '' }
          onLate = { () => {
            for (const step of steps) throwAway(step);
          } }
        />
      ) : null }
      { isLost ? (
        <Notice
          says = { `there is no ${ selected } here` }
          why = 'it was deleted, or never was'
        />
      ) : null }
      { loose.length > 0 ? (
        <Notice
          says = {
            loose.length === 1
              ? 'one arrow is not drawn'
              : `${ loose.length } arrows are not drawn`
          }
          why = { `${ loose
            .slice(0, NAMED)
            .map(({ id, lost }) => `${ id } ends on ${ lost }, which is not there`)
            .join(
              '; ',
            ) }${ loose.length > NAMED ? `; and ${ loose.length - NAMED } more` : '' }` }
        />
      ) : null }
    </output>
  );
};
/** so many arrows are named one by one */
const NAMED = 3;

const Notice = (props: NoticeProps) => {
  const late = useEffectEvent(() => props.onLate?.());
  useEffect(() => {
    const timer = setTimeout(() => late(), READ_MS);

    return () => clearTimeout(timer);
  }, []);

  return (
    <p className = 'slab rounded-xl px-3.5 py-2.5 text-sm wrap-anywhere'>
      <span className = 'font-medium'>{ props.says }</span>{ ' ' }
      <span className = 'text-muted-foreground'>{ props.why }</span>
      { props.onClose ? (
        <Button
          className = 'key -my-1.5 ml-2 rounded-lg'
          size = 'sm'
          variant = 'ghost'
          onClick = { props.onClose }>
          ok
        </Button>
      ) : null }
    </p>
  );
};

const READ_MS = 5000;

interface NoticeProps {
  onClose?: () => void;
  /** once it was read */
  onLate?:  () => void;
  says:     string;
  why:      string;
}

interface BlueprintPageProps {
  /** the path names its comments, or one of them */
  isInComments?: boolean;
  name:          string;
  openComment?:  number | undefined;
  /** the part the path names */
  selected?:     string | undefined;
}

interface DeskProps extends BlueprintPageProps {
  error: Error | null;
  view:  ReturnType<typeof useBlueprint>[ 'data' ];
}

interface NoticesProps {
  /** his edits of the drawing that are held up or refused */
  edits:        readonly Press[];
  error:        Error | null;
  /** the card stands at the right */
  isBesideCard: boolean;
  selected:     string | undefined;
  view:         BlueprintView | undefined;
}
