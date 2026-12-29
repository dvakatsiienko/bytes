import { useRef } from 'react';
import { cn } from 'cn';
import { DraftingCompassIcon } from 'lucide-react';
import { flushSync } from 'react-dom';

import { blueprintsPath } from '../../wire/index.ts';
import type { KeyPage } from '@/keys';
import { KeyCaps, useKeys } from '@/keys';
import { handleLinkClick } from '@/nav';
import { Keys } from '@/shell/keys';
import { LensMark } from '@/shell/lens-mark';
import { Settings } from '@/shell/settings';

/** the one head of every page, always in the same corner: the mode, the way to the other one, the keys, the settings, and the name of what is open. The name goes last, and nothing before it asks what is open, so all of that stands still as he goes in and out */
export const Head = (props: HeadProps) => {
  const { open } = props;
  const { icon: Icon, path } = MODES[ props.mode ];

  const otherRef = useRef<HTMLAnchorElement>(null);
  useKeys('modes', {
    does: {
      goOver: () => {
        // as his mouse does: whatever had the focus is left and drawn so, and the link is followed only then, or an end he had not kept is sent twice
        flushSync(() => otherRef.current?.focus({ preventScroll: true }));
        otherRef.current?.click();
      },
    },
    is: { isThere: true },
  });

  const modeListJSX = MODE_NAMES.map((name) => {
    const { icon: ModeIcon, path: href } = MODES[ name ];
    const isCurrent = name === props.mode;
    const current = open ? 'true' : 'page';

    return (
      <a
        key = { name }
        ref = { isCurrent ? undefined : otherRef }
        aria-current = { isCurrent ? current : undefined }
        aria-label = { name }
        href = { href }
        title = { name }
        className = { cn(
          'flex h-7 items-center justify-center rounded-lg px-2.5 text-sm font-medium transition-colors outline-none hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid',
          isCurrent ? 'tile text-foreground' : 'text-muted-foreground',
        ) }
        onClick = { handleLinkClick }>
        { /* words wherever the name still fits beside them with the panel there, or put away and the pointer's hint there. By the window, for a list has more room and is to look the same */ }
        <ModeIcon
          aria-hidden
          className = 'size-4 min-[56rem]:hidden [@media(30rem<=width<42rem)]:hidden'
        />
        <span className = 'max-[30rem]:hidden [@media(42rem<=width<56rem)]:hidden'>
          { name }
        </span>
      </a>
    );
  });

  return (
    <header
      data-over
      className = { cn(
        // over the panel too: the list of keys hangs from it
        'slab top-3 left-3 z-30 flex h-12 max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-2xl pl-3.5',
        open ? 'absolute pr-3.5' : 'fixed pr-2',
        // beside what stands at the right: over a drawing the pointer's hint and the way back to the list; over a design «comment» too, once the desk has room for it up there
        open &&
          (props.mode === 'blueprints'
            ? props.isPanelAway
              ? '@2xl:max-w-[calc(100%-20.5rem)]'
              : '@2xl:max-w-[calc(100%-12.5rem)]'
            : props.isPanelAway
              ? '@5xl:max-w-[calc(100%-34.5rem)]'
              : '@5xl:max-w-[calc(100%-27rem)]'),
      ) }>
      <a
        aria-label = { `all ${ props.mode }` }
        className = 'shrink-0 rounded-md transition-colors hover:text-muted-foreground'
        href = { path }
        title = { `all ${ props.mode }` }
        onClick = { handleLinkClick }>
        <Icon aria-hidden className = 'size-5' />
      </a>
      <nav
        aria-label = 'designs and blueprints'
        className = 'well flex shrink-0 gap-1 rounded-xl p-1'>
        { modeListJSX }
        <span className = 'flex items-center pr-1'>
          <KeyCaps of = 'otherMode' />
        </span>
      </nav>
      <Keys shows = { props.keys } />
      <Settings />
      { open ? (
        <h1 className = 'max-w-80 min-w-0 text-base font-semibold tracking-[-0.01em]'>
          <a
            className = 'block truncate rounded-sm px-1 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
            href = { open.path }
            title = { open.name }
            onClick = { handleLinkClick }>
            { open.name }
          </a>
        </h1>
      ) : (
        <h1 className = 'sr-only'>{ props.mode }</h1>
      ) }
      { open?.round === undefined ? null : (
        <span className = 'shrink-0 text-sm text-muted-foreground tabular-nums @max-sm:hidden'>
          round { open.round }
        </span>
      ) }
    </header>
  );
};

const MODE_NAMES = [ 'designs', 'blueprints' ] as const;
const MODES = {
  blueprints: { icon: DraftingCompassIcon, path: blueprintsPath },
  designs:    { icon: LensMark, path: '/' },
} as const;

interface HeadProps {
  /** the button that brings the panel back stands at the right */
  isPanelAway?: boolean;
  /** the page whose keys `?` lists */
  keys:         KeyPage;
  mode:         (typeof MODE_NAMES)[ number ];
  /** what is open; a list has none */
  open?:        { name: string; path: string; round?: number };
}
