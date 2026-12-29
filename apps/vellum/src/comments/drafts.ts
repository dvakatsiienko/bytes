import type {
  Address,
  BlueprintSpot,
  CommentView,
  CommentWord,
  DesignView,
  Near,
} from '../../wire/index.ts';
import { nameInOurs } from '../../wire/index.ts';
import { spokenName, typedIn } from '@/comments/spoken.ts';
import { createDrafts } from '@/drafts';
import { homeReads } from '@/http';
import { plainWords } from '@/words';

/** the words typed in a comment's line and not saved yet: a new comment, a reply, or new words for an old one */
const lines = createDrafts<Draft>('unsaved-comments');

const TYPED_HERE = 'typed-here';

export const useDrafts = lines.use;
export const useIsKept = lines.useIsKept;
export const draftsNow = lines.now;
export const draftOf = lines.get;
export const dropDraft = lines.drop;
export const settleDraft = lines.settle;
export const restoreDraft = lines.restore;

export const lineName = (
  design: string,
  kind: 'open' | 'reply' | 'reword',
  what: number | string,
) => `${ design }/${ kind }/${ what }`;

/** the line of his answer: under one that asks it belongs to the question that stands there now, not to the number alone */
export const replyLine = (
  design: string,
  { asks, number, words }: Pick<CommentView, 'asks' | 'number' | 'words'>,
) => {
  const line = lineName(design, 'reply', number);
  // an earlier build kept them by the number alone: for which question is not known, so they stand aside
  if (!asks) return line;
  const asked = words.filter(
    ({ by, kind }) => by !== 'dima' && (kind === 'open' || kind === 'reply'),
  );

  return `${ line }/${ asked.length }`;
};

/** every line of words under one comment, the ones he typed for an earlier question too */
export const isReplyLine = (name: string, design: string, number: number) => {
  const line = lineName(design, 'reply', number);

  return name === line || name.startsWith(`${ line }/`);
};

/** words he typed for a question that an agent changed since: they answer nothing until he brings them back */
export const asideOf = (
  drafts: Readonly<Record<string, Draft>>,
  design: string,
  comment: Pick<CommentView, 'asks' | 'number' | 'words'>,
) =>
  Object.entries(drafts).filter(
    ([ name, draft ]) =>
      isReplyLine(name, design, comment.number) &&
      name !== replyLine(design, comment) &&
      !isEmpty(draft),
  );

/** they stand in the line again, before what he typed there since */
export const bringBack = (from: string, to: string) => {
  const old = draftOf(from);
  if (!old) return;
  const now = draftOf(to);
  typeLine(
    to,
    { design: old.design, kind: 'reply', to: old.to },
    [ old.text, now?.text ].filter((text) => text?.trim()).join('\n'),
    [ ...new Set([ ...(old.pictures ?? []), ...(now?.pictures ?? []) ]) ],
  );
  dropDraft(from);
};

/** the page draws the line first; the cursor stands after the last word */
export const focusLine = (name: string) =>
  requestAnimationFrame(() => {
    const line = document.querySelector<HTMLTextAreaElement>(
      `[data-line="${ CSS.escape(name) }"]`,
    );
    line?.focus();
    line?.setSelectionRange(line.value.length, line.value.length);
  });

/** new words get a new key, so the server takes them even when an earlier try landed unheard */
export const typeLine = (
  name: string,
  about: Omit<Draft, 'key' | 'pictures' | 'text'>,
  text: string,
  pictures = draftOf(name)?.pictures ?? [],
) => {
  if (text === '' && pictures.length === 0) dropDraft(name);
  else {
    const key = crypto.randomUUID();
    typedHere.set(name, key);
    lines.set(name, {
      ...about,
      key,
      pictures,
      storeId: homeReads.storeId(about.design),
      text,
    });
  }
};

/** he said it here: what the line holds is this tab's to save, whoever typed it */
export const holdLine = (name: string) => {
  const draft = draftOf(name);
  if (draft) typedHere.set(name, draft.key);
};

/** all tabs share a line: false in one that only shows it, and once another one typed in it after this */
export const isTypedHere = (name: string) => {
  const draft = draftOf(name);

  // with nothing in it there is nothing of another tab's
  return !draft || draft.key === typedHere.get(name);
};

/**
 * The last words this tab typed in each line, by their key. A page that goes leaves them to the next one of its tab, and
 * that one takes them away: a tab that was doubled, and one that was killed, leave nothing.
 */
const typedHere = (() => {
  try {
    const left = sessionStorage.getItem(TYPED_HERE) ?? '[]';
    sessionStorage.removeItem(TYPED_HERE);

    return new Map(
      (JSON.parse(left) as [string, string][]).map(([ name, key ]) => [
        nameInOurs(name),
        key,
      ]),
    );
  } catch {
    return new Map<string, string>();
  }
})();
// back from the browser's own store of pages it still knows them
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) sessionStorage.removeItem(TYPED_HERE);
});
window.addEventListener('pagehide', () => {
  try {
    sessionStorage.setItem(TYPED_HERE, JSON.stringify([ ...typedHere ]));
  } catch {
    // full or blocked: the words wait under «typed and not saved»
  }
});

export const addPicture = (
  name: string,
  about: Omit<Draft, 'key' | 'pictures' | 'text'>,
  picture: string,
) => {
  const { pictures = [], text = '' } = draftOf(name) ?? {};
  typeLine(name, about, text, [ ...pictures, picture ]);
};

export const takeOutPicture = (name: string, picture: string) => {
  const draft = draftOf(name);
  if (draft)
    typeLine(
      name,
      draft,
      draft.text,
      draft.pictures?.filter((one) => one !== picture),
    );
};

export const isEmpty = (draft: Draft | undefined) =>
  !draft || (draft.text.trim() === '' && !draft.pictures?.length);

/** nothing in the line is new */
export const isAsSaid = (draft: Draft, word: CommentWord | undefined) =>
  word !== undefined &&
  draft.text.trim() === typedIn(word) &&
  (draft.pictures ?? []).join() === (word.pictures ?? []).join();

/** what a line is about, in words; one under a comment has that one's number alone */
export const calledIn = (to: Draft[ 'to' ]) => {
  if ('comment' in to) return `#${ to.comment }`;

  return 'spot' in to ? plainWords(to.called) : spokenName(to.address);
};

/** where comments are said, a design or a blueprint: a blueprint has no decisions and no screens, and its name is its home */
export type CommentHome = Pick<
  DesignView,
  'decisions' | 'screens' | 'brokenComments' | 'comments' | 'name' | 'round'
>;

/** where a new comment goes */
export type NewPlace =
  | { address: Address; screen: string }
  | {
      called:  string;
      drawing: number;
      /** what an empty spot held to as he pressed it */
      near?:   Near | undefined;
      /** the words of the part as he pressed it */
      said?:   string | undefined;
      spot:    BlueprintSpot;
    };

export interface Draft {
  /** the design, or the home of a blueprint */
  design:    string;
  /** the id the written line will carry */
  key:       string;
  kind:      'open' | 'reply' | 'resolve' | 'reword';
  /** by name; each is in the browser's store or on the server */
  pictures?: readonly string[];
  storeId?:  string | undefined;
  text:      string;
  /** a new comment's place; without it a reload could not tell what it was about */
  to:        NewPlace | { comment: number };
}
