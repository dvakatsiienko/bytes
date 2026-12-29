import { useEffect } from 'react';

import { blueprintPath } from '../../wire/index.ts';
import { useBlueprints } from '@/blueprint';
import { handleLinkClick } from '@/nav';
import { DrawingPicture } from '@/shell/drawing-picture';
import { Head } from '@/shell/head';
import { NewBlueprint } from '@/shell/new-blueprint';
import { useReadError } from '@/shell/new-build';
import { setTab } from '@/shell/tab.ts';
import { LinkedWords } from '@/words';

/** every drawing in the repos this server knows, also where a link to one that is not there lands */
export const BlueprintList = (props: { missing?: string }) => {
  const blueprints = useBlueprints();
  const readError = useReadError(blueprints.error);
  useEffect(() => setTab('blueprints · vellum', 0), []);

  const blueprintListJSX = blueprints.data?.map(
    ({ name, outline, repo, says, why }) => {
      return (
        <li
          key = { `${ repo }/${ name }` }
          className = 'tile relative flex flex-col gap-4 rounded-3xl p-4 transition-[translate] duration-150 ease-out has-[a]:hover:-translate-y-0.5'>
          { outline ? <DrawingPicture outline = { outline } /> : null }
          <div className = 'mt-auto flex flex-col gap-1 px-2 pb-2'>
            { why ? (
              <span className = 'text-[17px]/6 font-semibold tracking-[-0.01em]'>
                { name }
              </span>
            ) : (
              <a
                className = 'self-start rounded-sm text-[17px]/6 font-semibold tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid'
                href = { blueprintPath(name) }
                onClick = { handleLinkClick }>
                { name }
              </a>
            ) }
            { says ? (
              // over the link that covers the whole tile
              <span className = 'text-sm wrap-anywhere [&_a]:relative [&_a]:z-1'>
                <LinkedWords>{ says }</LinkedWords>
              </span>
            ) : null }
            { why ? (
              <span className = 'text-sm text-destructive'>{ why }</span>
            ) : null }
          </div>
        </li>
      );
    },
  );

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
      </div>
    </main>
  );
};
