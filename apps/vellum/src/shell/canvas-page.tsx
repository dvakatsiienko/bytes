import { useEffect } from 'react';

import type { CanvasView } from '../../wire/index.ts';
import { canvasesPath, canvasPath, pictureIn } from '../../wire/index.ts';
import { Drawing, useCanvas } from '@/canvas';
import { isMissing, isUnreachable } from '@/http';
import { handleLinkClick } from '@/nav';
import { CanvasList } from '@/shell/canvas-list';
import { Keys } from '@/shell/keys';
import { Lens } from '@/shell/lens';
import { errorText, Section } from '@/shell/section';
import { setTab } from '@/shell/tab.ts';

/** one drawing over the whole window; the path says which, and which of its parts is selected */
export const CanvasPage = (props: CanvasPageProps) => {
  const canvas = useCanvas(props.name);
  const { data: view, error } = canvas;
  const isMade = view !== undefined;
  // the list that stood here while there was none gave the tab its own name
  useEffect(() => setTab(`${ props.name } · vellum`, 0), [ isMade, props.name ]);

  if (canvas.isPending) return <main aria-busy className = 'loupe-desk h-dvh' />;
  // one that was drawn a moment ago stays, and what became of it is said over it
  if (!view && isMissing(error))
    return <CanvasList missing = { errorText(error) } />;
  const parts = view?.parts;
  const picture = pictureIn(location.search);
  if (picture && parts)
    return (
      <main className = 'loupe-desk relative h-dvh overflow-clip'>
        <Drawing name = { props.name } parts = { parts } picture = { picture } />
      </main>
    );

  return (
    <main className = 'loupe-desk relative h-dvh overflow-clip'>
      <header className = 'slab absolute top-3 left-3 z-20 flex h-12 max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-2xl pr-2 pl-3.5'>
        <a
          aria-label = 'vellum, all jobs'
          className = 'rounded-md transition-colors hover:text-muted-foreground'
          href = '/'
          title = 'all jobs'
          onClick = { handleLinkClick }>
          <Lens />
        </a>
        <h1 className = 'min-w-0 text-base font-semibold tracking-[-0.01em]'>
          <a
            className = 'block truncate rounded-sm px-1 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
            href = { canvasPath(props.name) }
            title = { props.name }
            onClick = { handleLinkClick }>
            { props.name }
          </a>
        </h1>
        { view ? (
          <span className = 'shrink-0 text-sm text-muted-foreground'>
            in { view.repo }
          </span>
        ) : null }
        <a
          className = 'shrink-0 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'
          href = { canvasesPath }
          onClick = { handleLinkClick }>
          all canvases
        </a>
        <Keys shows = 'canvas' />
      </header>
      { parts ? (
        <Section name = 'drawing'>
          <Drawing name = { props.name } parts = { parts } selected = { props.selected } />
        </Section>
      ) : null }
      <Notices error = { error } selected = { props.selected } view = { view } />
    </main>
  );
};

/** what is wrong with what he looks at, over the drawing; nothing when all is well */
const Notices = (props: NoticesProps) => {
  const { error, selected, view } = props;
  const why = error ? errorText(error) : view?.why;
  const isLost =
    selected !== undefined && view?.parts && !(selected in view.parts);
  const loose = view?.loose ?? [];

  return (
    <output className = 'pointer-events-none absolute inset-x-3 top-18 z-10 flex flex-col items-center gap-2 *:pointer-events-auto *:max-w-xl'>
      { why ? (
        <Notice
          says = {
            !view?.parts
              ? 'nothing to show'
              : error || view.isLast
                ? 'showing the last good drawing'
                : 'no edit goes in'
          }
          why = {
            isUnreachable(error)
              ? 'the local server does not answer; the page goes on by itself when it is back'
              : why
          }
        />
      ) : null }
      { isLost ? (
        <Notice
          says = { `there is no ${ selected } here` }
          why = 'it was deleted, or never was'
        />
      ) : null }
      { loose.length > 0 ? (
        <Notice
          says = {
            loose.length === 1
              ? 'one arrow is not drawn'
              : `${ loose.length } arrows are not drawn`
          }
          why = { `${ loose
            .slice(0, NAMED)
            .map(({ id, lost }) => `${ id } ends on ${ lost }, which is not there`)
            .join(
              '; ',
            ) }${ loose.length > NAMED ? `; and ${ loose.length - NAMED } more` : '' }` }
        />
      ) : null }
    </output>
  );
};
/** so many arrows are named one by one */
const NAMED = 3;

const Notice = (props: { says: string; why: string }) => {
  return (
    <p className = 'slab rounded-xl px-3.5 py-2.5 text-sm wrap-anywhere'>
      <span className = 'font-medium'>{ props.says }</span>{ ' ' }
      <span className = 'text-muted-foreground'>{ props.why }</span>
    </p>
  );
};

interface CanvasPageProps {
  name:     string;
  /** the part the path names */
  selected: string | undefined;
}

interface NoticesProps {
  error:    Error | null;
  selected: string | undefined;
  view:     CanvasView | undefined;
}
