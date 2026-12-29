import { cn } from 'cn';
import { DraftingCompassIcon } from 'lucide-react';

import { blueprintsPath } from '../../wire/index.ts';
import type { KeyPage } from '@/keys';
import { handleLinkClick } from '@/nav';
import { Keys } from '@/shell/keys';
import { LensMark } from '@/shell/lens-mark';
import { Settings } from '@/shell/settings';

/** the one head of every page, always in the same corner: the mode, the name of what is open, the way to the other mode, the keys and the settings */
export const Head = (props: HeadProps) => {
  const { open } = props;
  const { icon: Icon, path } = MODES[ props.mode ];

  const modeListJSX = MODE_NAMES.map((name) => {
    const { icon: ModeIcon, path: href } = MODES[ name ];
    const isCurrent = name === props.mode;
    const current = open ? 'true' : 'page';

    return (
      <a
        key = { name }
        aria-current = { isCurrent ? current : undefined }
        aria-label = { name }
        href = { href }
        title = { name }
        className = { cn(
          'flex h-7 items-center justify-center rounded-lg px-2.5 text-sm font-medium transition-colors outline-none hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid',
          isCurrent ? 'tile text-foreground' : 'text-muted-foreground',
        ) }
        onClick = { handleLinkClick }>
        { open ? <ModeIcon aria-hidden className = 'size-4 @3xl:hidden' /> : null }
        <span className = { cn(open && 'hidden @3xl:inline') }>{ name }</span>
      </a>
    );
  });

  return (
    <header
      data-over
      className = { cn(
        // over the panel too: the list of keys hangs from it
        'slab top-3 left-3 z-30 flex h-12 max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-2xl pr-2 pl-3.5',
        open ? 'absolute @2xl:max-w-[calc(100%-24rem)]' : 'fixed',
        // beside «comment», its hint, and the way back to the panel
        open &&
          (props.isPanelAway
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
        <span className = 'shrink-0 text-sm text-muted-foreground tabular-nums'>
          round { open.round }
        </span>
      ) }
      <nav
        aria-label = 'designs and blueprints'
        className = 'well flex shrink-0 gap-1 rounded-xl p-1'>
        { modeListJSX }
      </nav>
      <Keys shows = { props.keys } />
      <Settings />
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
