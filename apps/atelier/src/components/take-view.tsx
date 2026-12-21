import { useEffect, useRef, useState } from 'react';
import { Button, buttonVariants } from '@ui/kit/components/button';
import { Input } from '@ui/kit/components/input';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@ui/kit/components/popover';
import { Textarea } from '@ui/kit/components/textarea';
import { useAtom, useSetAtom } from 'jotai';
import {
  ArchiveIcon,
  CopyIcon,
  DownloadIcon,
  GitCompareIcon,
  SlidersHorizontalIcon,
  StarIcon,
} from 'lucide-react';

import type { Piece } from '../../art/pieces.ts';
import type { Take, TakeList } from '../../server/takes.ts';
import { useRoute } from '../route.ts';
import { compareModeAtom, stashFormAtom, zoomAtom } from '../state.ts';
import { useTakeActions } from '../take-actions.ts';
import { takeUrl, useShownTake } from '../takes.ts';
import { Segmented } from './segmented';

/** a second click within this long makes a double-click, which zooms the canvas; macOS's default is about as long */
const DOUBLE_CLICK_MS = 300;

/** the webp a shot made; a click opens it in the zoom */
export const TakeImage = (props: TakeImageProps) => {
  const setZoom = useSetAtom(zoomAtom);
  const pendingClick = useRef<ReturnType<typeof setTimeout>>(undefined);
  // a click just before the view changes must not open the viewer over the next one
  useEffect(() => () => clearTimeout(pendingClick.current), []);
  const aspectRatio = `${ props.piece.size.w } / ${ props.piece.size.h }`;
  const openViewer = () =>
    setZoom({
      alt: `${ props.piece.title }, take ${ props.take.id }`,
      src: takeUrl(props.take),
    });

  return (
    <button
      data-inset-ring
      aria-label = { `zoom into take ${ props.take.id }` }
      className = 'block w-full cursor-zoom-in'
      type = 'button'
      onClick = { (event) => {
        clearTimeout(pendingClick.current);
        // a zoomed canvas is already the zoom; its drags end in a click
        if (event.currentTarget.closest('[data-zoomed="true"]')) return;
        // Enter or Space opens at once; a mouse click waits out a double-click, which zooms the canvas instead
        if (event.detail === 0) return openViewer();
        if (event.detail === 1)
          pendingClick.current = setTimeout(openViewer, DOUBLE_CLICK_MS);
      } }>
      <img
        alt = { `${ props.piece.title }, take ${ props.take.id }` }
        className = 'block h-auto w-full'
        data-rendered = { `${ props.take.piece }:${ props.take.id }` }
        height = { props.piece.size.h }
        src = { takeUrl(props.take) }
        style = {{ aspectRatio }}
        width = { props.piece.size.w }
      />
    </button>
  );
};

/** the compare on screen: which two takes, side by side or under one slider, and the way back */
export const CompareCard = () => {
  const { view } = useRoute();
  const [ mode, setMode ] = useAtom(compareModeAtom);
  if (view.kind !== 'compare') return null;

  return (
    <section aria-label = 'compare' className = 'flex flex-col gap-3 px-4 py-3.5'>
      <h2 className = 'text-base font-semibold'>
        take { view.a } <span className = 'font-normal text-ink-muted'>with</span>{ ' ' }
        take { view.b }
      </h2>
      <Segmented
        ariaLabel = 'compare mode'
        options = { compareOptions }
        value = { mode }
        onValueChange = { setMode }
      />
    </section>
  );
};

/** the take on screen, beside the canvas so its actions never scroll away; nothing on the live view */
export const TakePanel = (props: { piece: Piece }) => {
  const { list, take } = useShownTake(props.piece.id);

  return list && take ? <TakeRecord list = { list } take = { take } /> : null;
};

/** everything that makes a take reproducible, and what can be done to it */
const TakeRecord = (props: TakeRecordProps) => {
  const actions = useTakeActions();
  const isCurrent = props.list.current[ props.take.time ] === props.take.id;
  const others = props.list.takes.filter((take) => take.id !== props.take.id);
  const facts = [
    [ 'time', props.take.time ],
    [ 'seed', String(props.take.seed) ],
    [
      'frames',
      props.take.frames > 1 ? `${ props.take.frames }, looping` : 'still',
    ],
    [ 'source', props.take.sourceHash ],
    [ 'shot', new Date(props.take.shotAt).toLocaleString() ],
  ] as const;

  const factListJSX = facts.map(([ label, value ]) => {
    return (
      <div key = { label } className = 'flex flex-col last:col-span-2'>
        <dt className = 'text-sm text-ink-muted'>{ label }</dt>
        <dd className = 'font-mono text-[12px] break-all select-all'>{ value }</dd>
      </div>
    );
  });

  const compareListJSX = others.map((other) => {
    return (
      <li key = { other.id }>
        <button
          className = 'w-full rounded-sm px-2 py-1 text-left font-mono text-[12px] hover:bg-accent'
          type = 'button'
          onClick = { () => actions.compare(props.take, other) }>
          { other.id }
        </button>
      </li>
    );
  });

  return (
    <section
      aria-label = { `take ${ props.take.id }` }
      className = 'flex flex-col gap-3 px-4 py-3.5'>
      <header className = 'flex flex-wrap items-baseline gap-x-2 gap-y-1'>
        <h2 className = 'text-base font-semibold'>take { props.take.id }</h2>
        { isCurrent ? (
          <span className = 'text-sm text-ink-muted'>
            ● the current { props.take.time } take
          </span>
        ) : null }
        { props.take.stash ? (
          <span className = 'rounded-sm border border-dashed border-ink-muted px-1.5 text-sm text-ink-muted'>
            stashed
          </span>
        ) : null }
      </header>
      <dl className = 'grid grid-cols-2 gap-x-3 gap-y-2'>{ factListJSX }</dl>
      <NoteField
        key = { props.take.id }
        value = { props.take.note }
        onSave = { (note) => actions.saveNote(props.take, note) }
      />
      { props.take.stash ? (
        <div className = 'flex flex-col gap-1 rounded-md bg-fill p-3 text-sm'>
          <p>
            <span className = 'text-muted-foreground'>good: </span>
            { props.take.stash.good }
          </p>
          <p>
            <span className = 'text-muted-foreground'>not yet: </span>
            { props.take.stash.notYet }
          </p>
        </div>
      ) : null }
      <div className = 'flex flex-wrap gap-1.5'>
        <Button
          className = 'border-key-line bg-fill hover:bg-fill-on'
          disabled = { isCurrent }
          size = 'sm'
          variant = 'outline'
          onClick = { () => actions.promote(props.take) }>
          <StarIcon /> promote
        </Button>
        { props.take.stash ? (
          <Button
            size = 'sm'
            variant = 'outline'
            onClick = { () => actions.unstash(props.take) }>
            <ArchiveIcon /> unstash
          </Button>
        ) : (
          <StashForm key = { props.take.id } take = { props.take } />
        ) }
        <Popover>
          <PopoverTrigger
            disabled = { others.length === 0 }
            render = {
              <Button
                className = 'border-key-line bg-fill hover:bg-fill-on'
                size = 'sm'
                variant = 'outline'
              />
            }>
            <GitCompareIcon /> compare…
          </PopoverTrigger>
          <PopoverContent align = 'start' className = 'w-56 p-1'>
            <PopoverTitle className = 'px-2 py-1 text-sm text-muted-foreground'>
              compare { props.take.id } with
            </PopoverTitle>
            <ul className = 'max-h-64 overflow-y-auto'>{ compareListJSX }</ul>
          </PopoverContent>
        </Popover>
        <Button
          className = 'border-key-line bg-fill hover:bg-fill-on'
          size = 'sm'
          variant = 'outline'
          onClick = { () => actions.loadSettings(props.take) }>
          <SlidersHorizontalIcon /> use its settings
        </Button>
        <Button
          className = 'border-key-line bg-fill hover:bg-fill-on'
          size = 'sm'
          variant = 'outline'
          onClick = { () => actions.copyImage(props.take) }>
          <CopyIcon /> copy png
        </Button>
      </div>
      <div className = 'flex items-center gap-1'>
        <span className = 'mr-1 text-sm text-ink-muted'>download</span>
        <a
          className = { buttonVariants({ size: 'sm', variant: 'ghost' }) }
          download = { `${ props.take.piece }-${ props.take.id }.webp` }
          href = { takeUrl(props.take) }>
          <DownloadIcon /> webp
        </a>
        <a
          className = { buttonVariants({ size: 'sm', variant: 'ghost' }) }
          href = { takeUrl(props.take, 'shot.avif') }>
          <DownloadIcon /> avif
        </a>
        { props.take.files.includes('piece.svg') ? (
          <a
            className = { buttonVariants({ size: 'sm', variant: 'ghost' }) }
            download = { `${ props.take.piece }-${ props.take.id }.svg` }
            href = { takeUrl(props.take, 'piece.svg') }>
            <DownloadIcon /> svg
          </a>
        ) : null }
      </div>
    </section>
  );
};

const NoteField = (props: {
  value:  string;
  onSave: (note: string) => void;
}) => {
  const [ draft, setDraft ] = useState(props.value);
  const save = () => {
    if (draft.trim() !== props.value) props.onSave(draft.trim());
  };

  return (
    <div className = 'flex flex-col gap-1'>
      <label className = 'text-sm text-ink-muted' htmlFor = 'take-note'>
        note
      </label>
      <Input
        id = 'take-note'
        maxLength = { 200 }
        placeholder = 'one line: what this take tries'
        value = { draft }
        onBlur = { save }
        onChange = { (event) => setDraft(event.currentTarget.value) }
        onKeyDown = { (event) => {
          if (event.key === 'Enter') save();
        } }
      />
    </div>
  );
};

/** a take is stashed with two reasons, so it can come back later for the right job */
const StashForm = (props: { take: Take }) => {
  const actions = useTakeActions();
  const [ openFor, setOpenFor ] = useAtom(stashFormAtom);
  const [ good, setGood ] = useState('');
  const [ notYet, setNotYet ] = useState('');
  const isOpen = openFor === props.take.id;

  return (
    <Popover
      open = { isOpen }
      onOpenChange = { (open) => setOpenFor(open ? props.take.id : null) }>
      <PopoverTrigger
        render = {
          <Button
            className = 'border-key-line bg-fill hover:bg-fill-on'
            size = 'sm'
            variant = 'outline'
          />
        }>
        <ArchiveIcon /> stash…
      </PopoverTrigger>
      <PopoverContent align = 'start' className = 'w-80'>
        <form
          className = 'flex flex-col gap-3'
          onSubmit = { (event) => {
            event.preventDefault();
            actions.stash(props.take, good.trim(), notYet.trim());
            setOpenFor(null);
          } }>
          <PopoverTitle>stash { props.take.id }</PopoverTitle>
          <div className = 'flex flex-col gap-1 text-sm'>
            <label htmlFor = 'stash-good'>what is good about it</label>
            <Textarea
              required
              id = 'stash-good'
              maxLength = { 400 }
              value = { good }
              onChange = { (event) => setGood(event.currentTarget.value) }
            />
          </div>
          <div className = 'flex flex-col gap-1 text-sm'>
            <label htmlFor = 'stash-not-yet'>why it does not fit yet</label>
            <Textarea
              required
              id = 'stash-not-yet'
              maxLength = { 400 }
              value = { notYet }
              onChange = { (event) => setNotYet(event.currentTarget.value) }
            />
          </div>
          <Button size = 'sm' type = 'submit'>
            stash it
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
};

const compareOptions = [
  { label: 'side by side', value: 'side' },
  { label: 'slider', value: 'slider' },
] as const;

interface TakeImageProps {
  piece: Piece;
  take:  Take;
}

interface TakeRecordProps {
  list: TakeList;
  take: Take;
}
