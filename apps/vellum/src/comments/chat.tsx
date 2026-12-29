import { cn } from 'cn';

import type { CommentWord } from '../../wire/index.ts';
import { sayMaybeOn } from '../../wire/index.ts';
import { timeOf, wholeTimeOf } from '@/clock';
import { didOf, nameOf, typedIn } from '@/comments/spoken.ts';
import { AddedPictures } from '@/pictures';
import { LinkedWords } from '@/words';

/** all that was said on an open comment, oldest first: his at the right, an agent's at the left, a name where the speaker changes */
export const Chat = (props: ChatProps) => {
  const { home, words } = props;
  const wordListJSX = words.map((word, index) => {
    return (
      <Entry
        // the lines are only ever added to
        // oxlint-disable-next-line react/no-array-index-key
        key = { index }
        by = { word.by }
        isFirst = { words[ index - 1 ]?.by !== word.by }
        title = { wholeTimeOf(word.at) }>
        <time className = 'sr-only' dateTime = { word.at }>
          { timeOf(word.at) }
        </time>
        { didOf(word) ? (
          <p className = 'text-muted-foreground'>{ didOf(word) }</p>
        ) : null }
        { word.maybeOn ? (
          <p className = 'text-destructive'>{ sayMaybeOn(word.maybeOn) }</p>
        ) : null }
        <Typed text = { typedIn(word) } />
        <AgentsPick word = { word } />
        { word.pictures ? (
          <AddedPictures isSaved home = { home } names = { word.pictures } />
        ) : null }
      </Entry>
    );
  });
  const unsavedListJSX = props.unsaved.map(({ id, pictures, text }, index) => {
    return (
      <Entry
        key = { id }
        by = 'dima'
        isFirst = { index === 0 && words.at(-1)?.by !== 'dima' }>
        <p className = 'text-destructive'>not saved yet</p>
        <Typed text = { typedIn({ pictures, text }) } />
        <AddedPictures home = { home } names = { pictures } />
      </Entry>
    );
  });

  return (
    <ol data-chat className = 'flex flex-col gap-1'>
      { wordListJSX }
      { unsavedListJSX }
    </ol>
  );
};

const Entry = (props: {
  by:       string;
  children: React.ReactNode;
  /** the one before it is somebody else's, so it says whose it is */
  isFirst:  boolean;
  title?:   string;
}) => {
  const isHis = props.by === 'dima';

  return (
    <li
      data-said-by = { props.by }
      className = { cn(
        'flex flex-col gap-1',
        isHis ? 'items-end' : 'items-start',
        props.isFirst && 'not-first:mt-2.5',
      ) }>
      { props.isFirst ? (
        <p data-name className = 'px-1 text-xs font-semibold'>
          { nameOf(props.by) }
        </p>
      ) : null }
      <div
        data-bubble-of-words
        title = { props.title }
        className = { cn(
          'flex max-w-[88%] min-w-0 flex-col gap-1 rounded-2xl px-3 py-2 text-sm wrap-anywhere',
          isHis
            ? 'rounded-br-[4px] bg-(--pressed)'
            : 'rounded-bl-[4px] border bg-transparent',
        ) }>
        { props.children }
      </div>
    </li>
  );
};

const Typed = (props: { text: string }) => {
  return props.text === '' ? null : (
    <p className = 'whitespace-pre-wrap select-text'>
      <LinkedWords>{ props.text }</LinkedWords>
    </p>
  );
};

/** what a tick says yes to, letter by letter as the agent reads it: a link would hide its address */
const AgentsPick = (props: { word: CommentWord }) => {
  const { by, pick } = props.word;
  if (pick === undefined) return null;

  return (
    <p data-pick>
      <span className = 'text-muted-foreground'>{ nameOf(by) } would take:</span>{ ' ' }
      <span className = 'select-text'>{ pick }</span>
    </p>
  );
};

interface ChatProps {
  /** the design or the drawing, where its pictures are */
  home:    string;
  /** his, still on their way */
  unsaved: readonly {
    id:       string;
    pictures: readonly string[];
    text:     string;
  }[];
  words: readonly CommentWord[];
}
