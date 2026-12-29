import type { MouseEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';
import {
  CheckIcon,
  LinkIcon,
  MapPinOffIcon,
  RotateCcwIcon,
} from 'lucide-react';

import type { CommentView, CommentWord } from '../../wire/index.ts';
import {
  askPath,
  blueprintHome,
  commentPath,
  commentsPath,
  isSaidOn,
  sayMaybeOn,
  saySaidThen,
  sayTwin,
} from '../../wire/index.ts';
import { timeOf } from '@/clock';
import type { useWriteComment } from '@/comments/client.ts';
import { commentNow, sawOf } from '@/comments/client.ts';
import type { CommentHome, Draft } from '@/comments/drafts.ts';
import {
  asideOf,
  bringBack,
  calledIn,
  draftOf,
  dropDraft,
  focusLine,
  isAsSaid,
  isEmpty,
  isTypedHere,
  lineName,
  replyLine,
  restoreDraft,
  typeLine,
  useDrafts,
} from '@/comments/drafts.ts';
import {
  agentName,
  agentNames,
  spokenName,
  typedIn,
} from '@/comments/spoken.ts';
import {
  isSent,
  standingOf,
  standingWith,
  UNREAD,
} from '@/comments/standing.ts';
import { WordLine } from '@/comments/word-line';
import { hintOf, KeyCaps, spokenOf } from '@/keys';
import { MiddleCut } from '@/middle-cut';
import {
  dropFocus,
  handleLinkClick,
  handleRowClick,
  IN_PLACE,
  leaveLine,
  navigate,
  useInSight,
} from '@/nav';
import { isPressed, pressSend, WAKE } from '@/outbox';
import { AddedPictures, PictureCount } from '@/pictures';
import { FOLDING, FoldMark, ROW } from '@/rows';
import { ignoreRepeat, TickButton } from '@/tick';
import { offerUndo } from '@/undo';
import { LinkedWords, plainWords } from '@/words';

/** one comment of the list: its topic first, what it is on last; open, it shows all that was said and takes his answer */
export const Comment = (props: CommentProps) => {
  const { comment, isMoved, isOpen, design, write } = props;
  const rowRef = useRef<HTMLLIElement>(null);
  useInSight(rowRef, isOpen);
  const screen = design.screens.find(({ file }) => file === comment.screen);
  const [ first, ...rest ] = comment.words;
  const last = rest.findLast(({ mark, text }) => text !== '' || mark);
  const pictureCount = countIn(comment.words);
  // those that stand in place of words say their number there
  const namedCount = countIn(
    [ first, last ].filter((word) => word && typedIn(word) === ''),
  );
  const isUnsaved = write.isUnsaved(comment.number);
  const drafts = useDrafts();
  const isAsking = comment.asks !== undefined && comment.state === 'open';
  const isTyped = isAsking && !isEmpty(drafts[ replyLine(design.name, comment) ]);
  const aside = isAsking ? asideOf(drafts, design.name, comment) : [];
  const hasWords = isTyped || aside.length > 0;
  const standing = (() => {
    if (isTyped) return 'words, not ticked';

    return hasWords ? 'words, set aside' : standingWith(comment, isUnsaved);
  })();

  return (
    // by keyboard its link opens it
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      ref = { rowRef }
      data-row
      data-comment = { comment.number }
      data-open = { isOpen || undefined }
      tabIndex = { -1 }
      className = { cn(
        ROW,
        'flex flex-col',
        isOpen
          ? 'tile arrive my-2'
          : 'cursor-pointer transition-colors hover:bg-card/60',
      ) }
      onClick = {
        isOpen
          ? undefined
          : (event) =>
              handleRowClick(event, commentPath(design.name, comment.number))
      }>
      { /* the mark stands in the line, so what wraps goes under it */ }
      { /* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */ }
      <p
        data-topic
        data-folded = { isOpen ? undefined : '' }
        className = { cn(
          'text-[17px]/6 font-semibold tracking-[-0.01em] wrap-anywhere select-text',
          isOpen
            ? `rounded-t-2xl px-3.5 pt-3 whitespace-pre-wrap ${ FOLDING }`
            : 'mx-3.5 mt-3 line-clamp-3 whitespace-pre-line',
        ) }
        onClick = {
          isOpen
            ? (event) => handleRowClick(event, commentsPath(design.name), true)
            : undefined
        }>
        <FoldMark className = 'float-right mt-1 ml-2' isOpen = { isOpen } />
        <NumberMark
          comment = { comment }
          isLit = { isOpen || props.isNext }
          isSource = { isOpen && !isMoved }
          tie = { isOpen && !isMoved ? props.tie : undefined }
        />
        { first ? <Said word = { first } /> : null }
      </p>
      { /* drawn last, and before the line he answers in for the Tab key */ }
      <a
        data-row-link
        aria-current = { isOpen ? 'true' : undefined }
        draggable = { false }
        href = { commentPath(design.name, comment.number) }
        className = { cn(
          'order-last flex items-center gap-2 rounded-b-2xl px-3.5 pt-1 pb-3 text-xs text-muted-foreground transition-colors outline-none hover:text-foreground',
          isOpen && 'mt-1.5',
        ) }
        // a pointer click lets go of the focus, so the next Enter goes to the line
        onClick = { (event) => {
          handleLinkClick(event);
          dropFocus(event);
        } }>
        <span className = 'sr-only'>
          comment { comment.number }: { shortOf(plainWords(first?.text ?? '')) }
        </span>
        <MiddleCut>
          { comment.ask
            ? `your answer to ${ comment.ask.id }`
            : spokenName(comment.address) }
        </MiddleCut>
        { design.screens.length > 1 ? (
          <MiddleCut className = 'max-w-[40%] shrink-0'>
            { screen?.title ?? comment.screen }
          </MiddleCut>
        ) : null }
        { isMoved ? (
          <span className = 'shrink-0 rounded-sm border border-dashed px-1.5'>
            { comment.spot ? 'gone' : 'moved' }
          </span>
        ) : null }
        { standing ? (
          <span
            data-standing
            className = { cn(
              'ml-auto shrink-0',
              hasWords && 'font-medium text-foreground',
              isUnsaved && 'text-destructive',
            ) }>
            { standing }
          </span>
        ) : null }
      </a>
      { isOpen ? (
        <div className = 'flex flex-col gap-3.5 px-3.5 pt-1.5'>
          { first ? <SaidBy word = { first } /> : null }
          { first ? <AgentsPick word = { first } /> : null }
          { first?.pictures ? (
            <AddedPictures isSaved home = { design.name } names = { first.pictures } />
          ) : null }
          { comment.ask ? (
            <p className = 'text-sm text-muted-foreground select-text'>
              <AskName ask = { comment.ask } design = { design } />
              <LinkedWords>{ comment.ask.question }</LinkedWords>
            </p>
          ) : null }
          { comment.twinOf === undefined ? null : (
            <p className = 'text-sm text-muted-foreground'>
              { sayTwin(comment.twinOf) }
            </p>
          ) }
          <Words home = { design.name } words = { rest } />
          <UnsavedWords
            home = { design.name }
            words = { write.unsavedWordsOf(comment.number) }
          />
          { isMoved ? <MovedNote comment = { comment } /> : null }
          { comment.saidThen === undefined || isMoved ? null : (
            <p
              data-said-then
              className = 'text-sm wrap-break-word text-muted-foreground'>
              { saySaidThen(
                plainWords(comment.saidThen),
                plainWords(comment.saysNow ?? ''),
                !comment.spot,
                160,
              ) }
            </p>
          ) }
          { comment.adrift && !isMoved ? (
            <p
              data-adrift
              className = 'text-sm wrap-break-word text-muted-foreground'>
              the drawing changed since: { quoted(comment.adrift.spoken) } is gone
            </p>
          ) : null }
          { isAsking ? (
            <AsideWords
              aside = { aside }
              onBringBack = { (name) => {
                const line = replyLine(design.name, comment);
                bringBack(name, line);
                focusLine(line);
              } }
            />
          ) : null }
          <Answer
            comment = { comment }
            design = { design.name }
            isUnread = { props.isUnread }
            write = { write }
            onDone = { props.onDone }
            onMark = { props.onMark }
            onRest = { props.onRest }
          />
        </div>
      ) : null }
      { !isOpen && last ? (
        <p
          data-folded
          className = 'mx-3.5 mt-1 line-clamp-3 text-sm wrap-break-word whitespace-pre-line text-muted-foreground select-text'>
          { nameOf(last.by) }:{ ' ' }
          { last.mark ? `${ didOf(last) }${ last.text ? ': ' : '' }` : null }
          { typedIn(last) || last.pictures ? <Said word = { last } /> : null }
        </p>
      ) : null }
      { !isOpen && pictureCount > namedCount ? (
        <p className = 'mt-1 px-3.5 text-sm text-muted-foreground'>
          <PictureCount count = { pictureCount } />
        </p>
      ) : null }
    </li>
  );
};

/** its number as it stands on the screen or the drawing; lit, it is the open one or the next that waits for him, and the line to its spot starts here */
const NumberMark = (props: {
  comment:  CommentView;
  isLit:    boolean;
  isSource: boolean;
  tie:      Tie | undefined;
}) => {
  const { number, turn } = props.comment;
  const { tie } = props;
  const isOff = tie?.isOn === false;
  const Mark = tie ? 'button' : 'span';

  return (
    <Mark
      data-lamp = { props.isSource || undefined }
      { ...(tie && {
        'aria-label':   `${ number }, the line to its spot`,
        'aria-pressed': tie.isOn,
        onClick:        (event: MouseEvent<HTMLElement>) => {
          tie.toggle();
          dropFocus(event);
        },
        title: 'the line to its spot',
        type:  'button',
      }) }
      className = { cn(
        'mr-2 inline-grid h-5.5 min-w-5.5 place-items-center rounded-full rounded-bl-[3px] border-[1.5px] px-1 align-[2px] text-xs tracking-normal font-semibold tabular-nums select-none',
        tie &&
          'relative cursor-pointer outline-none after:absolute after:-inset-1 hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring',
        isOff && 'border-(--ring-line) text-foreground',
        props.isLit &&
          !isOff &&
          'border-transparent bg-(--ring-line) text-white',
        !props.isLit &&
          (turn === 'dima'
            ? 'border-transparent bg-primary text-primary-foreground'
            : 'border-muted-foreground/40 text-muted-foreground'),
      ) }>
      { number }
    </Mark>
  );
};

/** what ties the open comment to its spot on a screen; a drawing has none */
export interface Tie {
  isOn:   boolean;
  toggle: () => void;
}

/** the words of one, or how many pictures stand in their place */
const Said = (props: { word: CommentWord }) => {
  const typed = typedIn(props.word);

  return typed === '' ? (
    <PictureCount count = { countIn([ props.word ]) } />
  ) : (
    <LinkedWords>{ typed }</LinkedWords>
  );
};

/** the way to the ask it answers, while that one still asks the same: an id is used again */
const AskName = (props: {
  ask:    NonNullable<CommentView[ 'ask' ]>;
  design: CommentHome;
}) => {
  const { ask, design } = props;
  const isThere = design.asks.some((one) => isSaidOn(ask, one, design.round));
  if (!isThere) return <span className = 'mr-1.5'>{ ask.id }</span>;

  return (
    <a
      className = 'mr-1.5 rounded-sm font-medium text-foreground underline underline-offset-2 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring'
      href = { askPath(design.name, ask.id) }
      onClick = { handleLinkClick }>
      { ask.id }
    </a>
  );
};

/** the words of a part among ours */
const quoted = (words: string) => `«${ plainWords(words).slice(0, 160) }»`;

/** the element is gone: what it was about is still said, in words */
const MovedNote = (props: { comment: CommentView }) => {
  const { address, place, spot } = props.comment;
  const why = place.is === 'moved' ? place.why : 'it is gone from the screen';

  return (
    <output className = 'well flex gap-2 rounded-xl px-3 py-2.5 text-sm'>
      <MapPinOffIcon aria-hidden className = 'mt-0.5 size-4 shrink-0' />
      <span className = 'min-w-0 wrap-break-word'>
        { spot ? (
          <span className = 'font-medium'>{ why }</span>
        ) : (
          <>
            <span className = 'font-medium'>moved</span>: { why }
          </>
        ) }
        . It was on «
        { plainWords(
          address.spoken || address.text || spokenName(address),
        ).slice(0, 160) }
        »
      </span>
    </output>
  );
};

const SaidBy = (props: { className?: string; word: CommentWord }) => {
  const { at, by } = props.word;

  return (
    <p
      className = { cn(
        'flex items-baseline gap-1.5 text-xs text-muted-foreground',
        props.className,
      ) }>
      <span className = 'font-semibold text-foreground'>{ nameOf(by) }</span>
      { didOf(props.word) }
      <time className = 'ml-auto tabular-nums' dateTime = { at }>
        { timeOf(at) }
      </time>
    </p>
  );
};

/** what a tick says yes to, letter by letter as the agent reads it: a link would hide its address */
const AgentsPick = (props: { word: CommentWord }) => {
  const { by, pick } = props.word;
  if (pick === undefined) return null;

  return (
    <p data-pick className = 'text-sm wrap-anywhere'>
      <span className = 'text-muted-foreground'>{ nameOf(by) } would take:</span>{ ' ' }
      <span className = 'select-text'>{ pick }</span>
    </p>
  );
};

/** what was said after it was opened */
const Words = (props: { home: string; words: readonly CommentWord[] }) => {
  if (props.words.length === 0) return null;
  const wordListJSX = props.words.map((word, index) => {
    return (
      <li
        // the lines are only ever added to
        // oxlint-disable-next-line react/no-array-index-key
        key = { index }
        className = 'flex flex-col gap-0.5 text-sm wrap-break-word'>
        <SaidBy word = { word } />
        { word.maybeOn ? (
          <p className = 'text-destructive'>{ sayMaybeOn(word.maybeOn) }</p>
        ) : null }
        { typedIn(word) ? (
          <p className = 'whitespace-pre-wrap select-text'>
            <LinkedWords>{ word.text }</LinkedWords>
          </p>
        ) : null }
        <AgentsPick word = { word } />
        { word.pictures ? (
          <AddedPictures isSaved home = { props.home } names = { word.pictures } />
        ) : null }
      </li>
    );
  });

  return <ol className = 'flex flex-col gap-3.5'>{ wordListJSX }</ol>;
};

const UnsavedWords = (props: {
  home:  string;
  words: { id: string; pictures: readonly string[]; text: string }[];
}) => {
  return props.words.map(({ id, pictures, text }) => {
    return (
      <div key = { id } className = 'text-sm wrap-break-word'>
        <span className = 'text-xs text-destructive'>not saved yet</span>
        <p className = 'whitespace-pre-wrap select-text'>
          <LinkedWords>{ typedIn({ pictures, text }) }</LinkedWords>
        </p>
        <AddedPictures home = { props.home } names = { pictures } />
      </div>
    );
  });
};

/** his line under it, and what else he can do with it */
const Answer = (
  props: Omit<CommentProps, 'isMoved' | 'isNext' | 'isOpen' | 'design'> & {
    design: string;
  },
) => {
  const { comment, design, write } = props;
  const { asks, number } = comment;
  const reply = replyLine(design, comment);
  const reword = lineName(design, 'reword', number);
  const about = { design, kind: 'reply', to: { comment: number } } as const;
  // new words a reload cut off open their line again
  const [ isRewording, setIsRewording ] = useState(
    () => draftOf(reword) !== undefined,
  );
  // an agent read it before his new words landed: they go under it instead of nowhere
  const { canReword } = comment;
  const [ opening ] = comment.words;
  const hintId = useId();
  const drafts = useDrafts();
  useEffect(() => {
    const draft = draftOf(reword);
    if (canReword || isRewording || !draft) return;
    // another tab has them under his hands
    if (!isTypedHere(reword)) return;
    const typed = draftOf(reply);
    if (!isAsSaid(draft, opening))
      typeLine(
        reply,
        { design, kind: 'reply', to: draft.to },
        typed?.text ? `${ typed.text }\n${ draft.text }` : draft.text,
        [ ...(typed?.pictures ?? []), ...(draft.pictures ?? []) ],
      );
    dropDraft(reword);
  }, [ canReword, isRewording, design, opening, reply, reword ]);
  const saw = sawOf(comment);
  const isOwn = comment.words[ 0 ]?.by === 'dima';
  const reopen = () => {
    if (props.isUnread()) return;
    // «resolve» stands in its place now, and a second press was meant for this one
    props.onRest();
    write.write(`reopen #${ number }`, [
      { comment: number, id: crypto.randomUUID(), kind: 'reopen', saw },
    ]);
  };

  // read meanwhile, the line stays under his hands, and what he types is his answer
  if (isRewording) {
    const save = () => {
      // another tab has them under his hands
      if (!isTypedHere(reword)) return;
      const draft = draftOf(reword);
      if (draft && isAsSaid(draft, opening)) dropDraft(reword);
      else write.saveLine(reword, canReword ? 'reword' : 'reply');
    };

    return (
      <div className = 'flex flex-col gap-1.5'>
        <WordLine
          isFocused
          isHintQuiet
          about = {{ ...about, kind: 'reword' }}
          hint = { `${ spokenOf('save') } saves the new words` }
          label = { `new words for comment ${ number }` }
          name = { reword }
          placeholder = 'your comment'
          onLeave = { () => {
            // words of a tab that is gone stay in sight until he saves them or goes on
            if (!isTypedHere(reword)) return;
            save();
            setIsRewording(false);
          } }
          onSave = { save }
        />
        { canReword ? null : (
          <output className = 'text-xs text-muted-foreground'>
            { agentNames(comment.readBy) || 'an agent' } has read it, so this goes
            under it as your answer
          </output>
        ) }
      </div>
    );
  }

  const save = () => write.saveTyped(reply);
  // on one that asks, words are an answer only with his tick: left, they stay in the line
  const leave = asks ? () => {} : save;
  const isAsking = asks !== undefined && comment.state === 'open';
  const isLineEmpty = isEmpty(drafts[ reply ]);
  const answer = (is: 'off' | 'replay' | 'tick', sendNow = false) => {
    if (props.onMark(comment, is, sendNow) && is !== 'off') leaveLine();
  };
  const pressResolve = () => {
    // the second press of a double click on the one before
    if (props.isUnread() || commentNow(design, comment).state !== 'open')
      return;
    props.onRest();
    write.resolve(comment);
    // the press kept the focus in the line, and he is done with it
    if (document.activeElement instanceof HTMLTextAreaElement)
      document.activeElement.blur();
    props.onDone();
  };

  // there the letters alone are the tools'
  const isOnDrawing = design.startsWith(blueprintHome(''));

  return (
    <div className = 'flex flex-col gap-2'>
      <WordLine
        isHintQuiet
        about = { about }
        hintId = { hintId }
        label = { `answer comment ${ number }` }
        name = { reply }
        placeholder = { isAsking ? 'add a note' : placeholderOf(comment) }
        hint = {
          isAsking
            ? askingHintOf(comment, asks, isLineEmpty)
            : lineHintOf(comment)
        }
        // more words on one that waits for an agent end nothing
        onEnter = { () => {
          if (comment.turn === 'dima' && !isAsking) props.onDone();
        } }
        onLeave = { leave }
        onSave = { leave }
        onSubmit = {
          isAsking
            ? (sendNow) => {
                // a second Enter in the empty line takes nothing back
                if (
                  isLineEmpty &&
                  (sendNow ? isSent(comment) : asks.is === 'ticked')
                )
                  return true;

                return props.onMark(
                  comment,
                  sendNow && isLineEmpty && asks.is === 'replay'
                    ? 'replay'
                    : 'tick',
                  sendNow,
                );
              }
            : asks &&
              (() => {
                save();

                return true;
              })
        }
      />
      <div className = 'flex flex-wrap items-center gap-1.5'>
        { isAsking ? (
          <div className = 'flex gap-1'>
            <TickButton
              canTick
              className = 'h-9 min-w-20 rounded-r-md px-3'
              hintId = { hintId }
              holding = { JSON.stringify([ number, asks.is, saw ]) }
              isTicked = { asks.is === 'ticked' && isLineEmpty }
              isHandedOver = {
                asks.is === 'ticked' && isLineEmpty && isSent(comment)
              }
              onTick = { (sendNow) => answer('tick', sendNow) }
              onUntick = { () => answer('off') }
            />
            <Button
              data-replay
              aria-pressed = { asks.is === 'replay' && isLineEmpty }
              className = 'key h-9 rounded-l-md rounded-r-xl px-3'
              variant = 'ghost'
              title = {
                asks.pick === undefined
                  ? 'the agent asks again another way, with your words in mind when there are some'
                  : 'the agent makes another proposal, with your words in mind when there are some'
              }
              onClick = { () =>
                answer(asks.is === 'replay' && isLineEmpty ? 'off' : 'replay')
              }
              onKeyDown = { ignoreRepeat }
              onMouseDown = { keepFocus }>
              { asks.is === 'replay' && isLineEmpty ? (
                <CheckIcon aria-hidden />
              ) : (
                <RotateCcwIcon aria-hidden />
              ) }
              replay <KeyCaps isDrawing = { isOnDrawing } of = 'replay' />
            </Button>
          </div>
        ) : null }
        { isAsking &&
        isOnDrawing &&
        asks.is !== 'open' &&
        standingOf(comment) === UNREAD ? (
          <Button
            className = 'key h-9 rounded-xl px-3'
            disabled = { !comment.isUnsent }
            variant = 'ghost'
            onClick = { () => pressSend(design) }
            onMouseDown = { keepFocus }>
            { WAKE }
          </Button>
        ) : null }
        { comment.state === 'open' ? (
          <Button
            data-resolve
            className = { isAsking ? 'px-2' : 'key h-9 rounded-xl px-3.5' }
            size = { isAsking ? 'sm' : undefined }
            variant = 'ghost'
            title = {
              isOwn ? `settle (${ hintOf('resolve', isOnDrawing) })` : undefined
            }
            onClick = { pressResolve }
            onMouseDown = { keepFocus }>
            { isOwn ? (
              'settle'
            ) : (
              <>
                resolve <KeyCaps isDrawing = { isOnDrawing } of = 'resolve' />
              </>
            ) }
          </Button>
        ) : (
          <Button
            className = 'key h-9 rounded-xl px-3.5'
            variant = 'ghost'
            onClick = { reopen }>
            reopen
          </Button>
        ) }
        { comment.canReword ? (
          <Button
            size = 'sm'
            variant = 'ghost'
            onClick = { () => {
              // words he typed before and that never landed stay
              if (!draftOf(reword))
                typeLine(
                  reword,
                  { ...about, kind: 'reword' },
                  opening ? typedIn(opening) : '',
                  opening?.pictures,
                );
              setIsRewording(true);
            } }>
            reword
          </Button>
        ) : null }
        { comment.canRemove ? (
          <Button
            size = 'sm'
            variant = 'ghost'
            onClick = { () => {
              write.takeBack(comment);
              // the screens stay where he looks
              navigate(commentsPath(design), IN_PLACE);
            } }>
            take back
          </Button>
        ) : null }
        <CopyLink path = { commentPath(design, number) } />
      </div>
    </div>
  );
};

/** typed for a question the agent changed since: a tick on the new one must not send them */
const AsideWords = (props: {
  aside:       [string, Draft][];
  onBringBack: (name: string) => void;
}) => {
  return props.aside.map(([ name, draft ]) => {
    return (
      <div
        key = { name }
        data-aside
        className = 'well flex flex-col gap-1 rounded-xl px-3 py-2.5 text-sm'>
        <p className = 'text-xs text-muted-foreground'>
          set aside: you typed this before the newest question
        </p>
        <p className = 'wrap-break-word whitespace-pre-wrap select-text'>
          <LinkedWords>{ draft.text }</LinkedWords>
        </p>
        <AddedPictures home = { draft.design } names = { draft.pictures ?? [] } />
        <div className = '-ml-2.5 flex flex-wrap gap-1'>
          <Button
            size = 'sm'
            variant = 'ghost'
            onClick = { () => props.onBringBack(name) }>
            put it in the line
          </Button>
          <Button
            size = 'sm'
            variant = 'ghost'
            onClick = { () => {
              dropDraft(name);
              offerUndo(
                `thrown away: your words on ${ calledIn(draft.to) }`,
                () => restoreDraft(name, draft, isPressed),
              );
            } }>
            throw away
          </Button>
        </div>
      </div>
    );
  });
};

/** its address, for whoever he wants to show it to */
const CopyLink = (props: { path: string }) => {
  const [ isCopied, setIsCopied ] = useState(false);

  return (
    <Button
      className = '-mr-1.5 ml-auto px-1.5'
      size = 'sm'
      title = { isCopied ? 'link copied' : 'copy link' }
      variant = 'ghost'
      onBlur = { () => setIsCopied(false) }
      onClick = { () => {
        navigator.clipboard
          .writeText(new URL(props.path, location.href).href)
          .then(
            () => setIsCopied(true),
            () => setIsCopied(false),
          );
      } }>
      { isCopied ? <CheckIcon aria-hidden /> : <LinkIcon aria-hidden /> }
      <span aria-live = 'polite' className = 'sr-only'>
        { isCopied ? 'link copied' : 'copy link' }
      </span>
    </Button>
  );
};

const placeholderOf = ({ canRemove, state }: CommentView) => {
  if (state !== 'open') return 'your answer opens it again';

  return canRemove ? 'add to it' : 'your answer';
};

const lineHintOf = ({ canRemove, state }: CommentView) => {
  if (state !== 'open')
    return `${ spokenOf('save') } saves your answer and opens it again`;

  return canRemove
    ? `${ spokenOf('save') } saves it under your comment`
    : `${ spokenOf('save') } saves your answer`;
};

const askingHintOf = (
  comment: CommentView,
  asks: NonNullable<CommentView[ 'asks' ]>,
  isLineEmpty: boolean,
) => {
  const { is, pick } = asks;
  if (!isLineEmpty)
    return `${ spokenOf('save') } ticks it with these words, «replay» asks for another proposal with them in mind`;
  if (is === 'open')
    return `${ spokenOf('answer') } or the tick says yes${ pick === undefined ? '' : ' to what is proposed' }, «replay» asks for ${ pick === undefined ? 'the question another way' : 'another proposal' }`;
  const standing = standingOf(comment);
  if (comment.spot && standing === UNREAD)
    return `${ is === 'ticked' ? 'ticked' : 'asked for another round' }, not read yet`;

  return standing;
};

const MARKED = {
  off:    'took the answer back',
  replay: 'asked for another round',
  tick:   'ticked it',
} as const;
const DID = {
  open:    '',
  remove:  'took it back',
  reopen:  'opened it again',
  reply:   '',
  resolve: 'resolved it',
} as const;
const didOf = ({ isAnswer, kind, mark }: CommentWord) => {
  if (mark === 'tick' && isAnswer) return 'answered';

  return mark ? MARKED[ mark ] : DID[ kind ];
};

const countIn = (words: readonly (CommentWord | undefined)[]) =>
  words.reduce((count, word) => count + (word?.pictures?.length ?? 0), 0);

/** the press leaves the focus in the line, so its words are not sent on their own first */
const keepFocus = (event: MouseEvent) => event.preventDefault();

const nameOf = (by: string) => (by === 'dima' ? 'you' : agentName(by));

/** its first words, and no half one at the end */
const shortOf = (text: string) =>
  /^.{0,120}(?!\S)/su.exec(text)?.[ 0 ] || text.slice(0, 120);

interface CommentProps {
  comment:  CommentView;
  isMoved:  boolean;
  /** none is open, and this is the first that waits for him */
  isNext:   boolean;
  isOpen:   boolean;
  /** it opened by itself a moment ago: a press now was meant for another one */
  isUnread: () => boolean;
  /** for a moment no press on the list does anything */
  onRest:   () => void;
  design:   CommentHome;
  /** he answered or resolved it */
  onDone:   () => void;
  /** he answered one that asks, or took that back; false when the press came too soon to count */
  onMark: (
    comment: CommentView,
    is: 'off' | 'replay' | 'tick',
    sendNow: boolean,
  ) => boolean;
  /** in the lens alone */
  tie?:  Tie | undefined;
  write: ReturnType<typeof useWriteComment>;
}
