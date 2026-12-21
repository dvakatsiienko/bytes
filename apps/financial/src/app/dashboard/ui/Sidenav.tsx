'use client';

import { PowerIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { authClient } from '@/lib/auth-client';

import { NavLinks } from './Navlinks';
import { display } from '@/theme/fonts';
import { AcmeLogo } from '@/ui/AcmeLogo';

export const Sidenav = () => {
  const router = useRouter();

  const handleSignOut = async () => {
    await authClient.signOut();
    router.push('/login');
  };

  return (
    <nav className = 'perforation flex h-full flex-col bg-bar/40 pl-4'>
      <Link
        className = 'flex h-20 items-end border-b border-rule px-4 pb-4 md:h-32'
        href = '/dashboard'>
        <span className = { `${ display.className } text-ink` }>
          <span className = 'w-32 md:w-40'>
            <AcmeLogo />
          </span>
        </span>
      </Link>

      <div className = 'flex grow flex-row justify-between gap-1 p-3 md:flex-col md:gap-0.5'>
        <NavLinks />

        <div className = 'hidden grow md:block' />

        <button
          className = 'flex h-11 w-full grow items-center justify-center gap-3 px-3 text-sm text-ink-soft transition-colors hover:bg-bar hover:text-ink md:flex-none md:justify-start'
          type = 'button'
          onClick = { handleSignOut }>
          <PowerIcon className = 'w-5' />
          <span className = 'hidden md:block'>Sign out</span>
        </button>
      </div>
    </nav>
  );
};
