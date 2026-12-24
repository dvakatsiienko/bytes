import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';

export const BenchNav = (props: BenchNavProps) => {
  const [ theme, setTheme ] = useState<Theme>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [ theme ]);

  const laneListJSX = props.laneList.map((lane) => {
    return (
      <Link
        key = { lane }
        activeProps = {{ className: 'text-foreground underline' }}
        className = 'rounded-sm px-2 py-1 font-mono text-sm text-muted-foreground underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'
        params = {{ lane }}
        to = '/bench/$lane'>
        { lane }
      </Link>
    );
  });

  const pageListJSX = props.pageList.map((page) => {
    return (
      <Link
        key = { page }
        activeProps = {{ className: 'text-foreground underline' }}
        className = 'rounded-sm px-2 py-1 font-mono text-sm text-muted-foreground underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'
        params = {{ page }}
        to = '/pages/$page'>
        { page }
      </Link>
    );
  });

  return (
    <nav className = 'border-b bg-card/60 backdrop-blur'>
      <div className = 'mx-auto flex max-w-5xl flex-wrap items-center gap-1 px-6 py-2'>
        { props.laneList.length > 0 ? (
          <span className = 'mr-2 font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase'>
            bench
          </span>
        ) : null }
        { laneListJSX }
        { props.pageList.length > 0 ? (
          <span className = 'mr-2 font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase not-first:ml-4'>
            pages
          </span>
        ) : null }
        { pageListJSX }
        <button
          aria-label = { `switch to ${ theme === 'dark' ? 'light' : 'dark' } theme` }
          className = 'ml-auto cursor-pointer rounded-sm border px-3 py-1 font-mono text-sm select-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring'
          type = 'button'
          onClick = { () => {
            setTheme(theme === 'dark' ? 'light' : 'dark');
          } }>
          { theme === 'dark' ? '☾ dark' : '☀ light' }
        </button>
      </div>
    </nav>
  );
};

const readInitialTheme = (): Theme => {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
};

interface BenchNavProps {
  laneList: string[];
  pageList: string[];
}

type Theme = 'dark' | 'light';
