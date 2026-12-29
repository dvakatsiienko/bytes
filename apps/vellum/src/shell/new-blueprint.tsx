import type { FormEvent } from 'react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@ui/kit/components/button';
import { Input } from '@ui/kit/components/input';
import { PlusIcon } from 'lucide-react';

import type { BlueprintEntry, DeletedBlueprint } from '../../wire/index.ts';
import { blueprintPath } from '../../wire/index.ts';
import { makeBlueprint } from '@/blueprint';
import { isKeyOf } from '@/keys';
import { navigate } from '@/nav';
import { whyNoName } from '@/shell/blueprint-name.ts';
import { GiveBack } from '@/shell/deleted-blueprints';
import { healthOptions } from '@/shell/new-build';
import { errorText } from '@/shell/section';
import { takeFocus } from '@/shell/take-focus.ts';

/** an empty drawing by a name he gives, in one of the repos; what is wrong with the name stands beside it, before anything is made */
export const NewBlueprint = (props: {
  blueprints: readonly BlueprintEntry[];
  deleted:    readonly DeletedBlueprint[];
  isFocused:  boolean;
  /** a deleted one is there again, in place of a new one */
  onBack:     (name: string) => void;
  onFocused:  () => void;
}) => {
  const [ isOpen, setIsOpen ] = useState(false);
  const [ name, setName ] = useState('');
  const [ picked, setPicked ] = useState<string>();
  const [ failed, setFailed ] = useState<{
    name: string;
    repo: string;
    why:  string;
  }>();
  const [ isMaking, setIsMaking ] = useState(false);
  const { data } = useQuery(healthOptions);
  const repos = data?.blueprints.repos.map(
    (path) => path.split('/').at(-1) ?? '',
  );
  const repo = picked ?? repos?.[ 0 ];
  if (!repos?.length) return null;
  if (!isOpen)
    return (
      <li>
        <Button
          ref = { props.isFocused ? takeFocus(props.onFocused) : undefined }
          className = 'h-full min-h-19 w-full gap-2 rounded-3xl border-2 border-dashed border-desk-ink/40 text-[17px]/6 font-semibold tracking-[-0.01em] text-desk-ink'
          variant = 'ghost'
          onClick = { () => setIsOpen(true) }>
          <PlusIcon aria-hidden /> new blueprint
        </Button>
      </li>
    );

  const slip = whyNoName(name, props.blueprints, props.deleted);
  const gone = props.deleted.find((one) => one.name === name);
  // the server said no to this very name and repo; it may be asked again
  const why =
    slip ??
    (failed?.name === name && failed.repo === repo ? failed.why : undefined);
  const make = async (event: FormEvent) => {
    event.preventDefault();
    if (name === '' || slip !== undefined || repo === undefined || isMaking)
      return;
    setIsMaking(true);
    try {
      await makeBlueprint(name, repo);
      navigate(blueprintPath(name));
    } catch (error) {
      setFailed({ name, repo, why: errorText(error) });
      setIsMaking(false);
    }
  };
  const repoListJSX = repos.map((one) => {
    return (
      <label
        key = { one }
        className = 'flex min-h-8 cursor-pointer items-center gap-1.5'>
        <input
          checked = { one === repo }
          className = 'cursor-pointer accent-primary'
          name = 'repo'
          type = 'radio'
          value = { one }
          onChange = { () => setPicked(one) }
        />
        { one }
      </label>
    );
  });

  return (
    <li className = 'tile rounded-3xl px-5 py-4'>
      <form
        className = 'flex flex-col gap-2.5'
        onSubmit = { (event) => void make(event) }>
        <Input
          // he pressed the button to write here
          // oxlint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          aria-describedby = 'new-blueprint-why'
          aria-invalid = { why !== undefined }
          aria-label = 'name of the new blueprint'
          autoComplete = 'off'
          className = 'h-9'
          maxLength = { 60 }
          placeholder = 'name'
          spellCheck = { false }
          value = { name }
          onChange = { (event) => setName(event.target.value) }
          onKeyDown = { (event) => {
            if (isKeyOf(event, 'back')) setIsOpen(false);
          } }
        />
        <div className = 'flex items-center justify-between gap-2 not-has-[output:not(:empty)]:hidden'>
          <output
            className = 'text-sm wrap-anywhere text-destructive'
            id = 'new-blueprint-why'>
            { why }
          </output>
          { gone ? (
            <GiveBack
              deleted = { gone }
              onBack = { (back) => {
                setIsOpen(false);
                setName('');
                props.onBack(back);
              } }
            />
          ) : null }
        </div>
        <fieldset className = 'flex flex-wrap gap-x-4 text-sm'>
          <legend className = 'sr-only'>in which repo</legend>
          { repoListJSX }
        </fieldset>
        <Button
          className = 'h-9 self-start rounded-xl px-4'
          disabled = { name === '' || slip !== undefined || isMaking }
          type = 'submit'>
          make it
        </Button>
      </form>
    </li>
  );
};
