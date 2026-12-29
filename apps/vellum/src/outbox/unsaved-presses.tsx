import { Button } from '@ui/kit/components/button';

import {
  addedPicture,
  decisionNameOf,
  isHomeBefore,
} from '../../wire/index.ts';
import { timeOf } from '@/clock';
import { SERVER_AWAY } from '@/http';
import { isStopped } from '@/outbox/in-force.ts';
import { noteAsComment } from '@/outbox/note-as-comment.ts';
import {
  goesWith,
  groupOf,
  isOnlyWords,
  isSameSubject,
  lacksPicture,
  picturesOf,
} from '@/outbox/outbox.ts';
import type { Outbox, Press } from '@/outbox/outbox.ts';
import { stepKeysOf } from '@/outbox/steps-behind.ts';
import { outbox, useOutbox } from '@/outbox/use-outbox.ts';
import { AddedPictures, keptPicture } from '@/pictures';
import { offerUndo } from '@/undo';
import { LinkedWords, plainWords } from '@/words';

/** what he pressed in a design and the server does not have: held up, or stopped; one just on its way is no news */
export const unsavedOf = ({ held, presses }: Outbox, design: string) =>
  presses.filter(
    (press) =>
      press.design === design &&
      !press.isQuiet &&
      (held.has(design) || isStopped(press)),
  );

/** they stand here until they land, or until he throws them away */
export const UnsavedPresses = (props: {
  isServerGone?:    boolean;
  /** the page says it in another place already */
  isServerTold?:    boolean;
  /** the drawing beside it says what became of his edits */
  isBesideDrawing?: boolean;
  /** on a page that is not the design's own */
  isNamed?:         boolean;
  /** where the decision of a press is now; `moved` has no pin, and takes a comment alone */
  placeOf?: (decision: {
    id:        string;
    question?: string | undefined;
  }) => 'gone' | 'here' | 'moved';
  design: string;
  round?: number;
}) => {
  const now = useOutbox();
  const unsaved = unsavedOf(now, props.design).filter(
    ({ call }) => !(props.isBesideDrawing && call === 'edit'),
  );
  if (unsaved.length === 0) return null;
  const waiting = unsaved.filter((press) => !isStopped(press));
  const reason = props.isServerGone ? SERVER_AWAY : now.held.get(props.design);
  const why = [
    reason === SERVER_AWAY && props.isServerTold ? undefined : reason,
    now.isKept ? undefined : LEAVE_OPEN,
  ]
    .filter(Boolean)
    .join('; ');
  const refused = unsaved.filter((press) => press.refused !== undefined);

  const groupListJSX = refused.map((press) => {
    const group = groupOf(unsaved, press);
    const hasSend = group.some(({ call }) => call === 'send');
    // no press on a question that is gone ever lands
    const place =
      press.call === 'answer' ? props.placeOf?.(press.body) : 'here';
    const isGone = place === 'gone' || place === 'moved';
    // nothing sends what was for an earlier drawing of the name
    const isOver = isHomeBefore(press.design);
    const hasWords = !isGone && !isOver && asWords(press) !== press;
    const comment = isGone
      ? asComment(press, place === 'moved' ? props.round : undefined)
      : undefined;

    return (
      <li key = { press.place } className = 'flex flex-col gap-1.5'>
        <Presses presses = { group } />
        <p className = 'text-destructive' role = 'alert'>
          not done: { press.refused }
        </p>
        <div className = '-ml-2.5 flex flex-wrap gap-1'>
          { isOver ||
          isGone ||
          isOfSeveral(press) ||
          (isMark(press) && !lacksPicture(press)) ? null : (
            <Button
              size = 'sm'
              variant = 'ghost'
              onClick = { () => outbox.pressAgain(press) }>
              { group.length === 1 ? 'press it again' : 'press them again' }
            </Button>
          ) }
          { lacksPicture(press) && !isOver ? (
            <Button
              size = 'sm'
              variant = 'ghost'
              onClick = { () => goWithoutGone(press) }>
              save it without the picture
            </Button>
          ) : null }
          { hasWords ? (
            <Button
              size = 'sm'
              variant = 'ghost'
              onClick = { () =>
                outbox.pressAgain(press, (one) => {
                  if (one.call === 'send') return undefined;
                  // what he did on another decision or comment leaned on nothing here
                  if (one.place !== press.place && !isSameSubject(one, press))
                    return one;
                  const words = asWords(one);

                  return isOnlyWords(words) ? words : undefined;
                })
              }>
              save the words alone
            </Button>
          ) : null }
          { comment ? (
            <Button
              size = 'sm'
              variant = 'ghost'
              onClick = { () =>
                // the ones behind it go as they are
                outbox.pressAgain(press, (one) =>
                  one.place === press.place ? comment : one,
                )
              }>
              make it a comment on its screen
            </Button>
          ) : null }
          { isMark(press) && group.length > 1 ? (
            <Button
              size = 'sm'
              variant = 'ghost'
              onClick = { () =>
                offerUndo(
                  `thrown away: ${ press.says }${ hasSend ? ', and the send behind it' : '' }`,
                  outbox.throwAwayAlone(press),
                )
              }>
              { hasSend
                ? 'throw away the first one and the send'
                : 'throw away the first one alone' }
            </Button>
          ) : null }
          <Button size = 'sm' variant = 'ghost' onClick = { () => throwAway(press) }>
            { isMark(press) && group.length > 1
              ? 'throw away all of them'
              : 'throw away' }
          </Button>
        </div>
      </li>
    );
  });

  return (
    <section
      aria-label = 'not saved yet'
      className = 'well mx-2 mb-2 flex max-h-72 shrink-0 flex-col gap-2 overflow-y-auto rounded-2xl px-3.5 py-3 text-sm max-md:max-h-44'
      data-unsaved = { unsaved.length }>
      <h2 className = 'font-medium text-destructive'>
        { unsaved.length } of yours not saved
        { props.isNamed ? ` in ${ props.design }` : null }
      </h2>
      { waiting.length > 0 ? (
        <>
          { why ? (
            <p className = 'text-muted-foreground' role = 'alert'>
              { why }
            </p>
          ) : null }
          <Presses isWaiting presses = { waiting } />
        </>
      ) : now.isKept ? null : (
        <p className = 'text-muted-foreground'>{ LEAVE_OPEN }</p>
      ) }
      { groupListJSX.length > 0 ? (
        <ul className = 'flex flex-col gap-3'>{ groupListJSX }</ul>
      ) : null }
    </section>
  );
};

/** the browser has no room for all of it, and a closed page would lose it */
export const LEAVE_OPEN = 'leave this page open';

/** a tick is a yes to what he read: refused, the question changed, and he ticks the new one himself; not so when a picture was all that failed */
/** it says how he saw each part, which is over: he does it anew on the drawing */
const isOfSeveral = (press: Press) =>
  press.call === 'edit' &&
  (press.body.does === 'several' || press.body.does === 'copy');

const isMark = (press: Press) =>
  press.call === 'comments' &&
  press.body.writes.some(
    (write) => write.kind === 'reply' && write.mark !== undefined,
  );

const throwAway = (press: Press) => {
  const [ , ...others ] = goesWith(outbox.read().presses, press);
  const keys = stepKeysOf(others);
  offerUndo(
    `thrown away: ${ press.says }${ keys && `, and the ${ keys } after it` }`,
    outbox.throwAway(press),
  );
};

const Presses = (props: {
  /** each can be thrown away by itself: what holds it up may never end */
  isWaiting?: boolean;
  presses:    readonly Press[];
}) => {
  const pressListJSX = props.presses.map((press) => {
    return (
      <li key = { press.place } className = 'wrap-break-word'>
        <time
          className = 'mr-2 text-xs text-muted-foreground tabular-nums'
          dateTime = { press.at }>
          { timeOf(press.at) }
        </time>
        { plainWords(press.says) }
        { press.text ? (
          <p className = 'whitespace-pre-wrap text-muted-foreground select-text'>
            <LinkedWords>{ press.text }</LinkedWords>
          </p>
        ) : null }
        <AddedPictures home = { press.design } names = { picturesOf(press) } />
        { props.isWaiting ? (
          <Button
            aria-label = { `throw away: ${ press.says }` }
            className = '-ml-2.5 block'
            size = 'sm'
            variant = 'ghost'
            onClick = { () => throwAway(press) }>
            throw away
          </Button>
        ) : null }
        { props.isWaiting && picturesOf(press).length > 0 ? (
          <Button
            className = '-ml-2.5 block'
            size = 'sm'
            variant = 'ghost'
            onClick = { () => goWithoutAny(press) }>
            save the words without pictures
          </Button>
        ) : null }
      </li>
    );
  });

  return <ul className = 'flex flex-col gap-1'>{ pressListJSX }</ul>;
};

/** the words of a refused answer, for the screen its question stood on */
const asComment = (
  { at, screen, body, call, design, place }: Press,
  round: number | undefined,
) =>
  call === 'answer' && screen && body.note !== ''
    ? {
        ...noteAsComment({
          decision: body.id,
          screen,
          id:       crypto.randomUUID(),
          question: body.question ?? body.id,
          round,
          text:     body.note,
        }),
        at,
        design,
        place,
      }
    : undefined;

/** the ones that were refused, and that are neither here nor on the server, go, and he keeps the others */
const goWithoutGone = async (press: Press) => {
  const names = picturesOf(press);
  const isThere = await Promise.all(
    names.map(async (name) => {
      if (press.lost?.includes(name)) return false;
      if (await keptPicture(name).catch(() => undefined)) return true;

      return fetch(addedPicture(press.design, name)).then(
        ({ ok }) => ok,
        () => true,
      );
    }),
  );
  const there = names.filter((_name, index) => isThere[ index ]);
  goWith(press, (pictures) => pictures.filter((name) => there.includes(name)));
};

/** what waits for its pictures goes without them; new words for a comment leave the ones it has */
const goWithoutAny = (press: Press) => goWith(press, () => undefined);

const goWith = (
  press: Press,
  choose: (pictures: string[]) => string[] | undefined,
) =>
  outbox.pressAgain(press, (one) =>
    one.place === press.place && one.call === 'comments'
      ? {
          ...one,
          body: {
            ...one.body,
            writes: one.body.writes.map((write) =>
              'pictures' in write && write.pictures
                ? { ...write, pictures: choose(write.pictures) }
                : write,
            ),
          },
        }
      : one,
  );

/** what he pressed can't be any more, and his words still can: a note under the decision, an answer under the comment */
const asWords = (press: Press): Press => {
  if (press.call === 'answer') {
    const { id, key, note, over, pick, question, isReady } = press.body;
    const isMore = pick !== null || isReady !== undefined;

    return note !== '' && isMore
      ? {
          ...press,
          body: { id, key, note, over, pick: null, question },
          says: `a note on ${ decisionNameOf(id) }`,
        }
      : press;
  }
  if (press.call !== 'comments') return press;
  const writes = press.body.writes.map((write) =>
    ((write.kind === 'resolve' || write.kind === 'reword') &&
      write.text !== '') ||
    // with no words of his own the text is the mark said in words
    (write.kind === 'reply' && write.mark && press.text !== undefined)
      ? {
          comment:  write.comment,
          id:       write.id,
          kind:     'reply' as const,
          pictures: write.pictures,
          text:     write.text,
        }
      : write,
  );

  return writes.some((write, index) => write !== press.body.writes[ index ])
    ? { ...press, body: { ...press.body, writes } }
    : press;
};
