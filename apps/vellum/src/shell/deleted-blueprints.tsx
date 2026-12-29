import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { ChevronDownIcon } from 'lucide-react';

import type { BlueprintEntry, DeletedBlueprint } from '../../wire/index.ts';
import { renameDeleted } from '@/blueprint';
import { dayOf, wholeTimeOf } from '@/clock';
import { whyNoName } from '@/shell/blueprint-name.ts';
import { DrawingPicture } from '@/shell/drawing-picture';
import { orSay } from '@/shell/give-back.ts';
import { GiveBack, KEY } from '@/shell/name-clash';
import { NameLine } from '@/shell/name-line';
import { errorText } from '@/shell/section';
import { endOfferAbout, offerUndo, useOffers } from '@/undo';

/** under the list: the archive of what he deleted, a number until he opens it; nothing goes from it by itself */
export const DeletedBlueprints = (props: {
  archive:    Archive;
  blueprints: readonly BlueprintEntry[];
  deleted:    readonly DeletedBlueprint[];
  onArchive:  Dispatch<SetStateAction<Archive>>;
  onBack:     (name: string) => void;
}) => {
  const { archive, deleted } = props;
  const offers = useOffers();
  const shown = deleted.filter(
    (one) =>
      keyOf(one) === archive.renaming ||
      // its undo line says the same
      !offers.some(({ about }) => about === one.undoes),
  );
  if (shown.length === 0) return null;
  const cardListJSX = shown.map((one) => {
    const key = keyOf(one);

    return (
      <DeletedCard
        key = { key }
        asked = { archive.asked }
        blueprints = { props.blueprints }
        deleted = { one }
        isRenaming = { key === archive.renaming }
        line = { archive.line }
        others = { deleted }
        hasTwin = { shown.some(
          ({ name, repo }) => name === one.name && repo !== one.repo,
        ) }
        onBack = { props.onBack }
        onRename = { () => props.onArchive({ isOpen: true, renaming: key }) }
        onRenamed = { () =>
          props.onArchive((now) =>
            now.renaming === key ? { isOpen: now.isOpen } : now,
          )
        }
      />
    );
  });

  return (
    <section
      data-deleted
      aria-label = 'deleted blueprints'
      className = 'flex flex-col items-start gap-3 text-sm text-desk-ink'>
      <Button
        aria-expanded = { archive.isOpen }
        className = 'group/deleted -ml-3 h-8 gap-1.5 rounded-xl px-3 text-desk-ink tabular-nums [@media(hover:none)]:h-11'
        size = 'sm'
        variant = 'ghost'
        onClick = { () => props.onArchive({ isOpen: !archive.isOpen }) }>
        { shown.length } deleted
        <ChevronDownIcon
          aria-hidden
          className = 'transition-transform duration-150 group-aria-expanded/deleted:rotate-180'
        />
      </Button>
      { archive.isOpen ? (
        <ul className = 'grid w-full grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-6'>
          { cardListJSX }
        </ul>
      ) : null }
    </section>
  );
};

/** one of the archive: it opens nowhere, and comes back or takes another name */
const DeletedCard = (props: {
  asked:      number | undefined;
  blueprints: readonly BlueprintEntry[];
  deleted:    DeletedBlueprint;
  /** another repo has a deleted one of this name too */
  hasTwin:    boolean;
  isRenaming: boolean;
  onBack:     (name: string) => void;
  onRename:   () => void;
  /** where he came from for its line, and goes back to */
  line:       HTMLElement | null | undefined;
  onRenamed:  () => void;
  others:     readonly DeletedBlueprint[];
}) => {
  const { at, name, outline, repo, undoes } = props.deleted;
  const renameRef = useRef<HTMLButtonElement>(null);
  const day = `deleted ${ dayOf(Date.parse(at)) }`;
  const cardRef = useRef<HTMLLIElement>(null);
  const close = () => {
    // a name that lands late takes him from nothing he went on to
    const isHere = cardRef.current?.contains(document.activeElement);
    props.onRenamed();
    if (!isHere) return;
    const back = props.line?.isConnected ? props.line : renameRef.current;
    back?.focus();
  };

  return (
    <li
      ref = { cardRef }
      className = 'tile flex flex-col gap-4 rounded-3xl p-4 text-foreground'>
      { outline ? <DrawingPicture outline = { outline } /> : null }
      <div className = 'flex flex-col gap-1 px-2 pb-2'>
        { props.isRenaming ? (
          <RenameLine
            key = { props.asked }
            blueprints = { props.blueprints }
            deleted = { props.deleted }
            others = { props.others }
            onClose = { close }
          />
        ) : (
          <span className = 'text-[17px]/6 font-semibold tracking-[-0.01em] wrap-anywhere'>
            { name }
          </span>
        ) }
        <span
          className = 'text-sm text-muted-foreground tabular-nums'
          title = { wholeTimeOf(at) }>
          { props.hasTwin ? `${ day }, in ${ repo }` : day }
        </span>
        <div className = 'mt-1.5 flex gap-2'>
          <GiveBack deleted = { props.deleted } onBack = { props.onBack } />
          <Button
            ref = { renameRef }
            aria-label = { `rename ${ name }` }
            aria-pressed = { props.isRenaming }
            className = { KEY }
            data-rename = { undoes }
            size = 'sm'
            variant = 'ghost'
            onClick = { props.isRenaming ? close : props.onRename }>
            rename
          </Button>
        </div>
      </div>
    </li>
  );
};

const RenameLine = (props: {
  blueprints: readonly BlueprintEntry[];
  deleted:    DeletedBlueprint;
  onClose:    () => void;
  others:     readonly DeletedBlueprint[];
}) => {
  const { name, repo, undoes } = props.deleted;
  const [ typed, setTyped ] = useState(name);
  const [ failed, setFailed ] = useState<{ name: string; why: string }>();
  const isBusyRef = useRef(false);
  /** he may shut it, or open another, while the name is on its way */
  const isThereRef = useRef(true);
  useEffect(() => {
    isThereRef.current = true;

    return () => {
      isThereRef.current = false;
    };
  }, []);
  const slip =
    typed === name
      ? undefined
      : whyNoName(typed, props.blueprints, props.others);
  const wrong = slip ?? (failed?.name === typed ? failed.why : undefined);
  const whyId = `why-deleted-${ repo }-${ name }`;
  const rename = async () => {
    if (typed === name) return props.onClose();
    if (typed === '' || slip !== undefined || isBusyRef.current) return;
    isBusyRef.current = true;
    try {
      await renameDeleted(name, typed, undoes);
    } catch (error) {
      const why = errorText(error);
      if (isThereRef.current) setFailed({ name: typed, why });
      else offerUndo(`the deleted ${ name } keeps its name: ${ why }`);
      isBusyRef.current = false;

      return;
    }
    // it would give back a name that is no more
    endOfferAbout(undoes);
    if (isThereRef.current) props.onClose();
    offerUndo(`the deleted ${ name } is ${ typed } now`, () =>
      orSay(`the deleted ${ typed } keeps its name`, () =>
        renameDeleted(typed, name, undoes),
      ),
    );
  };

  return (
    <>
      <NameLine
        isWrong = { wrong !== undefined }
        name = { name }
        typed = { typed }
        whyId = { whyId }
        onClose = { props.onClose }
        onSubmit = { () => void rename() }
        onType = { setTyped }
      />
      <output
        className = 'mt-1.5 text-sm wrap-anywhere text-destructive empty:hidden'
        id = { whyId }>
        { wrong }
      </output>
    </>
  );
};

/** the same under another name; one whose note is damaged goes by its place */
export const keyOf = ({ name, repo, undoes }: DeletedBlueprint) =>
  undoes || `${ repo }/${ name }`;

/** how the archive stands: `renaming` is the one whose name is a line now, and `line` where he came from for it */
export interface Archive {
  /** each «rename the old one» opens the line anew, also where it stood open */
  asked?:    number;
  isOpen:    boolean;
  line?:     HTMLElement | null;
  renaming?: string;
}
