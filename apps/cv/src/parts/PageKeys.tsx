'use client';

import { useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const PageKeys = () => {
  const pathname = usePathname();
  /** another page is asked for and not here yet: on a slow network that takes a while */
  const isAwayRef = useRef(false);
  // as the new page is put in, not once its fade is over, or a second press in the fade reads the old answer
  useLayoutEffect(() => {
    isAwayRef.current = false;
  }, [ pathname ]);

  const pageListJSX = pageList.map((page) => {
    return (
      <Link
        key = { page.href }
        aria-current = { pathname === page.href ? 'page' : undefined }
        aria-keyshortcuts = { page.hotkey }
        className = 'part-page'
        href = { page.href }
        onNavigate = { (event) => {
          const isAway = isAwayRef.current;
          isAwayRef.current = pathname !== page.href;
          // with another one on its way, the page he is on calls it off
          if (isAwayRef.current || isAway) return;
          // else it would fade into itself
          event.preventDefault();
          scrollTo(0, 0);
        } }>
        <kbd aria-hidden className = 'part-cap'>
          { page.hotkey }
        </kbd>
        { page.name }
      </Link>
    );
  });

  return (
    <nav
      aria-label = 'pages'
      className = 'flex items-center gap-[22px] column:gap-[12px] phone-small:gap-[6px]'>
      { pageListJSX }
    </nav>
  );
};

const pageList = [
  { hotkey: '1', href: '/', name: 'Cover' },
  { hotkey: '2', href: '/cv', name: 'CV' },
] as const;
