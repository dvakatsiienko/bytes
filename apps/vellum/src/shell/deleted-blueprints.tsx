import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { ChevronDownIcon } from 'lucide-react';

import type { BlueprintEntry, DeletedBlueprint } from '../../wire/index.ts';
import { recoverDeleted, renameDeleted } from '@/blueprint';
import { clockOf, dayOf, wholeTimeOf } from '@/clock';
import { whyNoName } from '@/shell/blueprint-name.ts';
import { DrawingPicture } from '@/shell/drawing-picture';
import { NameLine } from '@/shell/name-line';
import { orSay, recover, sayBack } from '@/shell/recover.ts';
import { errorText } from '@/shell/section';
import { isTyping } from '@/shell/take-focus.ts';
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
      one.undoes === archive.asks?.undoes ||
      // its undo line says the same
      !offers.some(({ about }) => about === one.undoes),
  );
  if (shown.length === 0) return null;
  const ask = (does: Asks[ 'does' ], { undoes }: DeletedBlueprint) =>
    props.onArchive({ asks: { does, undoes }, isOpen: true });
  const cardListJSX = shown.map((one) => {
    const twins = shown.filter(({ name }) => name === one.name);

    return (
      <DeletedCard
        key = { one.folder }
        blueprints = { props.blueprints }
        deleted = { one }
        hasTwin = { twins.length > 1 }
        isInTwoRepos = { twins.some(({ repo }) => repo !== one.repo) }
        asks = {
          one.undoes === archive.asks?.undoes ? archive.asks.does : undefined
        }
        onAsk = { (does) => ask(does, one) }
        onBack = { props.onBack }
        onNamed = { () =>
          props.onArchive((now) =>
            now.asks?.undoes === one.undoes ? { isOpen: now.isOpen } : now,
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
  /** its name is a line now, and what that is for */
  asks:         Asks[ 'does' ] | undefined;
  blueprints:   readonly BlueprintEntry[];
  deleted:      DeletedBlueprint;
  /** another deleted one had this name too */
  hasTwin:      boolean;
  isInTwoRepos: boolean;
  onAsk:        (does: Asks[ 'does' ]) => void;
  onBack:       (name: string) => void;
  onNamed:      () => void;
}) => {
  const { asks, deleted } = props;
  const { at, name, outline, repo } = deleted;
  const renameRef = useRef<HTMLButtonElement>(null);
  const recoverRef = useRef<HTMLButtonElement>(null);
  const time = Date.parse(at);
  const day = `deleted ${ dayOf(time) }${ props.hasTwin ? `, ${ clockOf(at) }` : '' }`;
  const cardRef = useRef<HTMLLIElement>(null);
  const close = () => {
    // a name that lands late takes him from nothing he went on to
    const isHere = cardRef.current?.contains(document.activeElement);
    props.onNamed();
    if (isHere) (asks === 'recover' ? recoverRef : renameRef).current?.focus();
  };

  return (
    <li
      ref = { cardRef }
      className = 'tile flex flex-col gap-4 rounded-3xl p-4 text-foreground'>
      { outline ? <DrawingPicture outline = { outline } /> : null }
      <div className = 'flex flex-col gap-1 px-2 pb-2'>
        { asks ? (
          <DeletedName
            key = { asks }
            blueprints = { props.blueprints }
            deleted = { deleted }
            does = { asks }
            onBack = { props.onBack }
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
          { props.isInTwoRepos ? `${ day }, in ${ repo }` : day }
        </span>
        <div className = 'mt-1.5 flex flex-wrap gap-2'>
          <Button
            ref = { recoverRef }
            aria-label = { `recover ${ name }` }
            className = { KEY }
            size = 'sm'
            variant = 'ghost'
            // it is off the list at once, and this button with it
            onClick = { () => {
              if (asks === 'recover') return close();
              void recover(deleted, {
                isTold:  true,
                onBack:  props.onBack,
                onTaken: () => props.onAsk('recover'),
              });
            } }>
            recover
          </Button>
          <Button
            ref = { renameRef }
            aria-label = { `rename deleted ${ name }` }
            aria-pressed = { asks === 'rename' }
            className = { KEY }
            size = 'sm'
            variant = 'ghost'
            onClick = { () =>
              asks === 'rename' ? close() : props.onAsk('rename')
            }>
            rename deleted
          </Button>
        </div>
      </div>
    </li>
  );
};
const KEY = 'key h-8 shrink-0 rounded-xl px-3 [@media(hover:none)]:h-11';

/** its name as a line: another one in the archive, or the one it comes back under where a live one has its own */
const DeletedName = (props: {
  blueprints: readonly BlueprintEntry[];
  deleted:    DeletedBlueprint;
  does:       Asks[ 'does' ];
  onBack:     (name: string) => void;
  onClose:    () => void;
}) => {
  const { deleted, does } = props;
  const { folder, name, undoes } = deleted;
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
    does === 'rename' && typed === name
      ? undefined
      : whyNoName(typed, props.blueprints);
  const wrong = slip ?? (failed?.name === typed ? failed.why : undefined);
  const whyId = `why-deleted-${ folder }`;
  const act = async () => {
    if (does === 'rename' && typed === name) return props.onClose();
    if (typed === '' || slip !== undefined || isBusyRef.current) return;
    isBusyRef.current = true;
    try {
      await (does === 'rename'
        ? renameDeleted(deleted, typed)
        : recoverDeleted(folder, undoes, typed));
    } catch (error) {
      const why = errorText(error);
      if (isThereRef.current) setFailed({ name: typed, why });
      else
        offerUndo(
          does === 'rename'
            ? `the deleted ${ name } keeps its name: ${ why }`
            : `${ name } stays deleted: ${ why }`,
        );
      isBusyRef.current = false;

      return;
    }
    if (does === 'recover') {
      sayBack(typed, undoes);
      if (isThereRef.current || !isTyping()) props.onBack(typed);

      return;
    }
    // it would say the name that is no more
    endOfferAbout(undoes);
    if (isThereRef.current) props.onClose();
    offerUndo(`the deleted ${ name } is ${ typed } now`, () =>
      orSay(`the deleted ${ typed } keeps its name`, () =>
        renameDeleted({ folder, name: typed, undoes }, name),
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
        onSubmit = { () => void act() }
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

interface Asks {
  does:   'recover' | 'rename';
  undoes: string;
}
/** how the archive stands: `asks` is the one whose name is a line now */
export interface Archive {
  asks?:  Asks;
  isOpen: boolean;
}
