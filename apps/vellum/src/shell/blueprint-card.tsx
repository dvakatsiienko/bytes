import type { FormEvent, MouseEvent } from 'react';
import { useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Input } from '@ui/kit/components/input';
import { cn } from 'cn';
import { PencilIcon, Trash2Icon } from 'lucide-react';

import type { BlueprintEntry, DeletedBlueprint } from '../../wire/index.ts';
import { blueprintPath, sayDeleted } from '../../wire/index.ts';
import { deleteBlueprint, renameBlueprint } from '@/blueprint';
import { isKeyOf } from '@/keys';
import { handleLinkClick } from '@/nav';
import { whyNoName } from '@/shell/blueprint-name.ts';
import { GiveBack } from '@/shell/deleted-blueprints';
import { DrawingPicture } from '@/shell/drawing-picture';
import { giveBack, orSay } from '@/shell/give-back.ts';
import { errorText } from '@/shell/section';
import { hasUnsavedWork } from '@/shell/unsaved-work.ts';
import { offerUndo } from '@/undo';
import { LinkedWords } from '@/words';

/** one drawing on the list: its picture, its name, and on hover the two things he can do to the whole of it */
export const BlueprintCard = (props: BlueprintCardProps) => {
  const { name, outline, repo, says, why } = props.blueprint;
  /** the new name as he types it; none while he does not */
  const [ typed, setTyped ] = useState<string>();
  const [ failed, setFailed ] = useState<{ name?: string; why: string }>();
  const [ isBusy, setIsBusy ] = useState(false);
  const renameRef = useRef<HTMLButtonElement>(null);

  const slip =
    typed === undefined || typed === name
      ? undefined
      : whyNoName(typed, props.blueprints, props.deleted);
  /** the name he types is that of a deleted one */
  const gone = props.deleted.find((one) => one.name === typed);
  // what the server said of one name is not true of the next
  const wrong =
    slip ??
    (failed && (failed.name === undefined || failed.name === typed)
      ? failed.why
      : undefined);
  /** nothing that he has here alone may be left behind under a name that is gone */
  const run = async (act: () => Promise<unknown>, as?: string) => {
    if (isBusy) return;
    const about = as === undefined ? {} : { name: as };
    if (hasUnsavedWork(name)) {
      setFailed({ ...about, why: UNSAVED });

      return;
    }
    setFailed(undefined);
    setIsBusy(true);
    try {
      await act();
    } catch (error) {
      setFailed({ ...about, why: errorText(error) });
    } finally {
      setIsBusy(false);
    }
  };
  const close = () => {
    setTyped(undefined);
    setFailed(undefined);
    renameRef.current?.focus();
  };
  const rename = async (event: FormEvent) => {
    event.preventDefault();
    if (typed === name) return close();
    if (!typed || slip !== undefined) return;
    await run(async () => {
      const undoes = await renameBlueprint(name, typed);
      props.onFocus(typed);
      offerUndo(`${ name } is ${ typed } now`, () =>
        orSay(`${ typed } keeps its name`, async () => {
          if (hasUnsavedWork(typed)) throw new Error(UNSAVED);
          await renameBlueprint(typed, name, undoes);
          props.onFocus(name);
        }),
      );
    }, typed);
  };
  const remove = (event: MouseEvent) => {
    const isByKeys = event.detail === 0;

    return run(() =>
      deleteBlueprint(name, (undoes) => {
        const focusAfter = () => props.onFocusNear(name);
        offerUndo(
          sayDeleted(name),
          () => giveBack(name, undoes, () => props.onFocus(name)),
          { about: undoes, ...(isByKeys ? { focusAfter } : {}) },
        );
        if (!isByKeys) focusAfter();
      }),
    );
  };

  /** once, or it would take the focus from him later */
  const takeFocus = (link: HTMLAnchorElement | null) => {
    if (!link) return;
    link.focus();
    props.onFocus(undefined);
  };

  const nameJSX = () => {
    if (typed !== undefined)
      return (
        // as high as the name it takes the place of
        <form
          className = '-mx-2 -my-1.5'
          onSubmit = { (event) => void rename(event) }>
          <Input
            // he pressed the button to write here
            // oxlint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            aria-describedby = { `why-${ repo }-${ name }` }
            aria-invalid = { wrong !== undefined }
            aria-label = { `new name of ${ name }` }
            autoComplete = 'off'
            className = 'h-9'
            enterKeyHint = 'done'
            maxLength = { 60 }
            spellCheck = { false }
            value = { typed }
            onChange = { (event) => setTyped(event.target.value) }
            onFocus = { (event) => event.target.select() }
            onKeyDown = { (event) => {
              if (isKeyOf(event, 'back')) close();
            } }
          />
        </form>
      );
    if (why) return <span className = { NAME }>{ name }</span>;

    return (
      <a
        ref = { props.isFocused ? takeFocus : undefined }
        href = { blueprintPath(name) }
        className = { cn(
          NAME,
          'self-start rounded-sm outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid',
        ) }
        onClick = { handleLinkClick }>
        { name }
      </a>
    );
  };

  return (
    <li className = 'group tile relative flex flex-col gap-4 rounded-3xl p-4 transition-[translate] duration-150 ease-out has-[a]:hover:-translate-y-0.5'>
      { outline ? <DrawingPicture outline = { outline } /> : null }
      <div
        className = { cn(
          'mt-auto flex flex-col gap-1 px-2 pb-2',
          // the two buttons stand beside it
          !outline && 'pr-20 [@media(hover:none)]:pr-24',
        ) }>
        { nameJSX() }
        { says ? (
          // over the link that covers the whole tile
          <span className = 'text-sm wrap-anywhere [&_a]:relative [&_a]:z-1'>
            <LinkedWords>{ says }</LinkedWords>
          </span>
        ) : null }
        { why ? <span className = 'text-sm text-destructive'>{ why }</span> : null }
        <div className = 'relative z-1 mt-1.5 flex items-center justify-between gap-2 not-has-[output:not(:empty)]:hidden'>
          <output
            className = 'text-sm wrap-anywhere text-destructive'
            id = { `why-${ repo }-${ name }` }>
            { wrong }
          </output>
          { gone ? (
            <GiveBack
              deleted = { gone }
              onBack = { (back) => {
                setTyped(undefined);
                props.onFocus(back);
              } }
            />
          ) : null }
        </div>
      </div>
      <div
        data-card-does
        className = { cn(
          'absolute z-1 flex gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-has-focus-visible:opacity-100 [@media(hover:none)]:opacity-100',
          outline ? 'top-6 right-6' : 'top-3 right-3',
        ) }>
        <Button
          ref = { renameRef }
          aria-label = { `rename ${ name }` }
          aria-pressed = { typed !== undefined }
          className = { DOES }
          size = 'icon'
          title = 'rename'
          variant = 'ghost'
          onClick = { () => {
            if (typed === undefined) {
              setFailed(undefined);
              setTyped(name);
            } else close();
          } }>
          <PencilIcon aria-hidden />
        </Button>
        <Button
          aria-label = { `delete ${ name }` }
          className = { DOES }
          size = 'icon'
          title = 'delete'
          variant = 'ghost'
          onClick = { (event) => void remove(event) }>
          <Trash2Icon aria-hidden />
        </Button>
      </div>
    </li>
  );
};

const NAME = 'text-[17px]/6 font-semibold tracking-[-0.01em]';
const DOES = 'key size-8 rounded-xl [@media(hover:none)]:size-11';
const UNSAVED = 'something on it is not saved yet: open it first';

interface BlueprintCardProps {
  blueprint:   BlueprintEntry;
  blueprints:  readonly BlueprintEntry[];
  deleted:     readonly DeletedBlueprint[];
  /** the card he left for it is gone */
  isFocused:   boolean;
  onFocus:     (name: string | undefined) => void;
  /** the card after this one, once it went */
  onFocusNear: (name: string) => void;
}
