import { blueprintsPath } from '../../wire/index.ts';
import { handleLinkClick } from '@/nav';
import { LensMark } from '@/shell/lens-mark';
import { Settings } from '@/shell/settings';

/** the head of the two lists, each with the way to the other */
export const ListHead = (props: { shows: 'blueprints' | 'designs' }) => {
  const [ other, href ] =
    props.shows === 'designs'
      ? [ 'blueprints', blueprintsPath ]
      : [ 'designs', '/' ];

  return (
    <header className = 'flex items-center gap-3'>
      <a
        aria-label = 'vellum, all designs'
        className = 'rounded-md transition-colors hover:text-muted-foreground'
        href = '/'
        onClick = { handleLinkClick }>
        <LensMark className = 'size-8' />
      </a>
      <h1 className = 'text-3xl font-semibold tracking-[-0.03em]'>
        { props.shows }
      </h1>
      <a
        className = 'ml-auto rounded-sm text-sm font-medium text-desk-ink underline-offset-4 hover:text-foreground hover:underline'
        href = { href }
        onClick = { handleLinkClick }>
        { other }
      </a>
      <Settings />
    </header>
  );
};
