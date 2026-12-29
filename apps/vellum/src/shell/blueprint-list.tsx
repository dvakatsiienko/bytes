import { useEffect, useState } from 'react';

import { blueprintHome } from '../../wire/index.ts';
import { useBlueprints, usePartDrafts } from '@/blueprint';
import { isEmpty, useLineDrafts } from '@/comments';
import { useOutbox } from '@/outbox';
import { BlueprintCard } from '@/shell/blueprint-card';
import { Head } from '@/shell/head';
import { NewBlueprint } from '@/shell/new-blueprint';
import { useReadError } from '@/shell/new-build';
import { setTab } from '@/shell/tab.ts';
import { UndoLines } from '@/undo';

/** every drawing in the repos this server knows, also where a link to one that is not there lands */
export const BlueprintList = (props: { missing?: string }) => {
  const blueprints = useBlueprints();
  const readError = useReadError(blueprints.error);
  useEffect(() => setTab('blueprints · vellum', 0), []);

  const hasUnsaved = useUnsavedWork();
  /** the card he was on went, so another one has the focus */
  const [ focused, setFocused ] = useState<string>();

  const all = blueprints.data ?? [];
  const blueprintListJSX = all.map((blueprint, index) => {
    const { name, repo } = blueprint;

    return (
      <BlueprintCard
        key = { `${ repo }/${ name }` }
        blueprint = { blueprint }
        blueprints = { all }
        isFocused = { focused === name }
        isUnsaved = { hasUnsaved(name) }
        next = { (all[ index + 1 ] ?? all[ index - 1 ])?.name }
        onFocus = { setFocused }
      />
    );
  });

  return (
    <main
      aria-busy = { blueprints.isPending }
      className = 'lens-desk flex min-h-dvh flex-col items-center px-6 pt-[max(5.5rem,12vh)] pb-[12vh] max-md:pt-22 max-md:pb-8'>
      <Head keys = 'list' mode = 'blueprints' />
      <div className = 'flex w-full max-w-4xl flex-col gap-6'>
        { props.missing === undefined ? null : (
          <p
            className = 'slab self-start rounded-2xl px-4 py-3 text-sm'
            role = 'alert'>
            { props.missing }
          </p>
        ) }
        { blueprints.error ? (
          <p
            className = 'slab self-start rounded-2xl px-4 py-3 text-sm text-destructive'
            role = 'alert'>
            { readError }
          </p>
        ) : null }
        <ul className = 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-6'>
          { blueprints.data ? (
            <NewBlueprint blueprints = { blueprints.data } />
          ) : null }
          { blueprintListJSX }
        </ul>
        { /* ten seconds are short, so it stands in the window however long the list is */ }
        <div className = 'slab sticky bottom-6 z-10 w-full max-w-md self-center rounded-3xl pt-2 not-has-[li]:invisible'>
          <UndoLines />
        </div>
      </div>
    </main>
  );
};

/** whether this browser has words or edits of a drawing that its server has not */
const useUnsavedWork = () => {
  const { presses } = useOutbox();
  const lines = useLineDrafts();
  const parts = usePartDrafts();

  return (name: string) => {
    const home = blueprintHome(name);

    return (
      presses.some(({ design }) => design === home) ||
      Object.entries(lines).some(
        ([ line, draft ]) => line.startsWith(`${ home }/`) && !isEmpty(draft),
      ) ||
      Object.values(parts).some((draft) => draft.home === home)
    );
  };
};
