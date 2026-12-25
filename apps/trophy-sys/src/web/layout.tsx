import { Link, Outlet } from '@tanstack/react-router';

import { NPSSO_INVALID, NPSSO_URL } from '../shared/types.ts';
import { ProfileBar } from './components/profile-bar.tsx';
import { ThemeToggle } from './components/theme-toggle.tsx';
import { useGames, useProfile } from './hooks/queries.ts';

export const TABS = [
  { label: 'library', to: '/library' },
  { label: 'campaign', to: '/campaign' },
  { label: 'journal', to: '/journal' },
  { label: 'console', to: '/console' },
] as const;

export const Layout = () => {
  const profile = useProfile();
  const games = useGames();

  const error = games.error?.message ?? profile.error?.message ?? null;

  const statusJSX =
    error === NPSSO_INVALID ? (
      <>
        PSN sign-in expired —{ ' ' }
        <a
          className = 'text-orange underline transition-colors hover:text-yellow focus-visible:outline focus-visible:outline-orange'
          href = { NPSSO_URL }
          rel = 'noreferrer'
          target = '_blank'>
          Get new NPSSO code.
        </a>
      </>
    ) : (
      (error ?? `${ games.data?.length ?? '--' } titles synced`)
    );

  return (
    <div className = 'flex h-full flex-col gap-5 p-6'>
      { /* Wrapping, because the row is a fixed set of controls plus a status
          string and there is no width at which truncating a tab is better than
          a second line. */ }
      <div className = 'flex flex-wrap items-center gap-x-4 gap-y-2'>
        <h1 className = 'text-lg'>
          <Link
            className = 'glow inline-block cursor-pointer py-0.5 tracking-[0.3em] text-orange transition-colors hover:text-yellow focus-visible:outline focus-visible:outline-orange'
            to = '/'>
            TROPHY.SYS
          </Link>
        </h1>

        <nav className = 'flex flex-wrap gap-1'>
          { TABS.map((tab) => {
            return (
              <Link
                key = { tab.to }
                activeProps = {{ className: 'border-orange text-orange' }}
                className = 'cursor-pointer border border-line px-3 py-1 text-[12px] tracking-[0.15em] text-dim uppercase transition-colors hover:border-dim hover:text-fg-soft focus-visible:outline focus-visible:outline-orange'
                to = { tab.to }>
                { tab.label }
              </Link>
            );
          }) }
        </nav>

        <ThemeToggle />

        <span className = 'ml-auto text-[12px] text-dim'>{ statusJSX }</span>
      </div>

      <ProfileBar profile = { profile.data ?? null } />

      <Outlet />
    </div>
  );
};
