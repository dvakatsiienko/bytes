import type { ReactNode } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@ui/kit/components/popover';
import { ChevronDown, SlidersHorizontal, Square } from 'lucide-react';

import { Hint } from '@/components/Hint.tsx';

import { LANGS, type Lang } from '@/api.ts';
import { pathOf } from '@/useLang.ts';

// the capsule on top: home, one tab per language, the shared settings and a stop for whatever plays
export const Header = (props: HeaderProps) => {
  const tabListJSX = LANGS.map(([lang, title]) => {
    const isOn = lang === props.lang;
    const isEdited = props.edited.includes(lang);
    const tabJSX = (
      <a
        aria-current={isOn ? 'page' : undefined}
        className='flex h-8 items-center gap-2 rounded-full px-3.5 text-sm focus-visible:relative focus-visible:z-10 text-pill-muted no-underline hover:bg-pill-hover hover:text-pill-ink aria-[current=page]:bg-white/16 aria-[current=page]:font-semibold aria-[current=page]:text-pill-ink'
        href={pathOf(lang)}
        onClick={(event) => {
          event.preventDefault();
          props.onLang(lang);
        }}>
        {title}
        {isEdited && (
          <>
            <i
              aria-hidden='true'
              className='block size-1.5 rounded-full bg-pill-accent'
            />
            <span className='sr-only'>, unsaved edits</span>
          </>
        )}
      </a>
    );
    return (
      <li key={lang}>
        {isEdited ? <Hint text='unsaved edits'>{tabJSX}</Hint> : tabJSX}
      </li>
    );
  });

  return (
    <header className='sticky top-3 z-30 flex min-h-[46px] flex-wrap items-center gap-2 rounded-[23px] border border-pill-line bg-pill pr-1.5 pl-2.5 text-sm text-pill-ink max-[599px]:py-1.5'>
      <h1 className='m-0 text-lg'>
        <a
          className='flex items-center gap-2 rounded-full py-1 pr-2.5 pl-1.5 font-bold text-pill-ink no-underline hover:bg-pill-hover'
          href='/'
          onClick={(event) => {
            event.preventDefault();
            props.onLang('en');
          }}>
          <MeterMark />
          speak
        </a>
      </h1>
      <nav
        aria-label='languages'
        className='ml-1 max-[599px]:order-last max-[599px]:ml-0 max-[599px]:w-full'>
        <ul className='m-0 flex list-none gap-0.5 p-0'>{tabListJSX}</ul>
      </nav>
      <span className='flex-1' />
      {props.problem && (
        <span
          className='min-w-0 select-text truncate px-1 text-pill-muted'
          role='status'
          title={props.problem}>
          {props.problem}
        </span>
      )}
      {props.onStart && (
        <button className={capClass} onClick={props.onStart} type='button'>
          start
        </button>
      )}
      <Popover>
        <PopoverTrigger className={capClass}>
          <SlidersHorizontal aria-hidden='true' className='size-3.5' />
          settings
          <ChevronDown aria-hidden='true' className='size-3.5' />
        </PopoverTrigger>
        <PopoverContent
          align='end'
          aria-label='settings'
          className={`dark float w-auto gap-0 overflow-visible rounded-[16px] rounded-t-none border border-t-0 border-pill-line bg-pill p-3 text-pill-ink ring-0 ${inwardCornersClass}`}
          // the trigger sits 8 px above the header's outer edge; 6 lays the popover over the header's 1 px bottom border, so
          // the two read as one shape with no line between
          sideOffset={6}>
          {props.settings}
        </PopoverContent>
      </Popover>
      <button
        className={`${capClass} disabled:cursor-not-allowed disabled:opacity-50`}
        disabled={props.onStart !== undefined}
        onClick={props.onStop}
        type='button'>
        <Square aria-hidden='true' className='size-3 fill-current' />
        stop
        <kbd className='rounded border border-pill-line px-1 font-sans text-xs leading-4 text-pill-muted'>
          F5
        </kbd>
      </button>
    </header>
  );
};

// the pill's meter as a still mark: five bars, centre-heavy, in the live indigo
const MeterMark = () => {
  const barListJSX = [0.35, 0.65, 1, 0.65, 0.35].map((height, index) => {
    return (
      <rect
        fill='var(--color-pill-accent)'
        height={16 * height}
        key={index}
        rx='1.25'
        width='2.5'
        x={3 + index * 4}
        y={12 - 8 * height}
      />
    );
  });
  return (
    <svg aria-hidden='true' className='size-6' viewBox='0 0 24 24'>
      {barListJSX}
    </svg>
  );
};

/* Styles */
const capClass =
  'flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/22 px-3 text-sm text-pill-ink hover:bg-pill-hover data-popup-open:bg-white/16';

// the popover hangs off the header's lower edge: two 16 px corners curve inward where they meet. each is 17 px square
// over the popover's own side border, and draws that border's 1 px line round its curve into the header's bottom
// border, so the edge runs as one line
const inwardCornersClass =
  'relative before:pointer-events-none before:absolute before:top-0 before:-left-[17px] before:size-[17px] before:bg-[radial-gradient(circle_at_0_100%,transparent_16px,var(--color-pill-line)_16.5px,var(--color-pill-line)_17px,transparent_17.5px),radial-gradient(circle_at_0_100%,transparent_16px,var(--color-pill)_16.5px)] after:pointer-events-none after:absolute after:top-0 after:-right-[17px] after:size-[17px] after:bg-[radial-gradient(circle_at_100%_100%,transparent_16px,var(--color-pill-line)_16.5px,var(--color-pill-line)_17px,transparent_17.5px),radial-gradient(circle_at_100%_100%,transparent_16px,var(--color-pill)_16.5px)]';

export const pillButtonClass =
  'h-8 rounded-full border border-pill-line px-3.5 text-sm text-pill-ink hover:bg-pill-hover disabled:opacity-50';

/* Types */
interface HeaderProps {
  // the languages an unsaved edit reaches: each tab carries a dot
  edited: Lang[];
  lang: Lang;
  onLang: (lang: Lang) => void;
  // given while x-speak is down: start asks launchd for it, and stop has nothing to stop
  onStart?: () => void;
  onStop: () => void;
  problem?: string;
  settings: ReactNode;
}
