import { useEffect, useState } from 'react';

import type { BlueprintEntry } from '../../wire/index.ts';
import { blueprintHome, isBlueprintHome } from '../../wire/index.ts';
import { useBlueprints, useDeletedBlueprints } from '@/blueprint';
import { UnsavedPresses, useOutbox } from '@/outbox';
import { BlueprintCard } from '@/shell/blueprint-card';
import { DeletedBlueprints, keyOf } from '@/shell/deleted-blueprints';
import type { Archive } from '@/shell/deleted-blueprints';
import { Head } from '@/shell/head';
import { LeftBehind } from '@/shell/left-behind';
import type { OnRenameOld } from '@/shell/name-clash';
import { NewBlueprint } from '@/shell/new-blueprint';
import { useReadError } from '@/shell/new-build';
import { setTab } from '@/shell/tab.ts';
import { UndoLines } from '@/undo';

/** every drawing in the repos this server knows, also where a link to one that is not there lands */
export const BlueprintList = (props: { missing?: string }) => {
  const blueprints = useBlueprints();
  const deleted = useDeletedBlueprints() ?? [];
  const readError = useReadError(blueprints.error);
  useEffect(() => setTab('blueprints · vellum', 0), []);

  const { presses } = useOutbox();
  /** the card he was on went, so another one has the focus */
  const [ focused, setFocused ] = useState<{ after: string } | { on: string }>();
  const focusOn = (name: string | undefined) =>
    setFocused(name === undefined ? undefined : { on: name });

  const [ archive, setArchive ] = useState<Archive>({ isOpen: false });
  const renameOld: OnRenameOld = (one, line) =>
    setArchive(({ asked = 0 }) => ({
      asked:    asked + 1,
      isOpen:   true,
      line,
      renaming: keyOf(one),
    }));
  // it went, and its line with it: should it come back, no line opens by itself
  if (
    archive.renaming !== undefined &&
    !deleted.some((one) => keyOf(one) === archive.renaming)
  )
    setArchive({ isOpen: archive.isOpen });

  const all = blueprints.data ?? [];
  const focusedName =
    focused && ('on' in focused ? focused.on : nextTo(focused.after, all));
  // of one that has another name by now, or is gone: no page is left to say it on
  const homes = new Set(all.map(({ name }) => blueprintHome(name)));
  const goneHomes = new Set(
    presses.flatMap(({ design }) =>
      blueprints.data && isBlueprintHome(design) && !homes.has(design)
        ? [ design ]
        : [],
    ),
  );
  const blueprintListJSX = all.map((blueprint) => {
    const { name, repo } = blueprint;

    return (
      <BlueprintCard
        key = { `${ repo }/${ name }` }
        blueprint = { blueprint }
        blueprints = { all }
        deleted = { deleted }
        isFocused = { focusedName === name }
        onFocus = { focusOn }
        onFocusNear = { (after) => setFocused({ after }) }
        onRenameOld = { renameOld }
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
        { /* over the cards: under a long list nobody finds them */ }
        { [ ...goneHomes ].map((home) => {
          return <UnsavedPresses key = { home } isNamed design = { home } />;
        }) }
        { blueprints.data ? <LeftBehind listed = { homes } /> : null }
        <ul className = 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-6'>
          { blueprints.data ? (
            <NewBlueprint
              blueprints = { blueprints.data }
              deleted = { deleted }
              // no card is left to have it
              isFocused = { focused !== undefined && focusedName === undefined }
              onBack = { focusOn }
              onFocused = { () => focusOn(undefined) }
              onRenameOld = { renameOld }
            />
          ) : null }
          { blueprintListJSX }
        </ul>
        <DeletedBlueprints
          archive = { archive }
          blueprints = { all }
          deleted = { deleted }
          onArchive = { setArchive }
          onBack = { focusOn }
        />
        { /* ten seconds are short, so it stands in the window however long the list is */ }
        <div className = 'slab sticky bottom-6 z-10 w-full max-w-md self-center rounded-3xl pt-2 not-has-[li]:invisible'>
          <UndoLines />
        </div>
      </div>
    </main>
  );
};

/** they stand by their names; one whose name is taken twice opens nowhere, and takes no focus */
const nextTo = (name: string, all: readonly BlueprintEntry[]) => {
  const others = all.filter((one) => one.name !== name && !one.why);

  return (others.find((one) => one.name > name) ?? others.at(-1))?.name;
};
