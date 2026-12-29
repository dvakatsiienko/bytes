import { useEffect, useState } from 'react';

import { blueprintHome, isBlueprintHome } from '../../wire/index.ts';
import { useBlueprints } from '@/blueprint';
import { UnsavedPresses, useOutbox } from '@/outbox';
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

  const { presses } = useOutbox();
  /** the card he was on went, so another one has the focus */
  const [ focused, setFocused ] = useState<string>();

  const all = blueprints.data ?? [];
  // of one that has another name by now, or is gone: no page is left to say it on
  const homes = new Set(all.map(({ name }) => blueprintHome(name)));
  const goneHomes = new Set(
    presses.flatMap(({ design }) =>
      blueprints.data && isBlueprintHome(design) && !homes.has(design)
        ? [ design ]
        : [],
    ),
  );
  const blueprintListJSX = all.map((blueprint, index) => {
    const { name, repo } = blueprint;

    return (
      <BlueprintCard
        key = { `${ repo }/${ name }` }
        blueprint = { blueprint }
        blueprints = { all }
        isFocused = { focused === name }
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
        { [ ...goneHomes ].map((home) => {
          return <UnsavedPresses key = { home } isNamed design = { home } />;
        }) }
      </div>
    </main>
  );
};
