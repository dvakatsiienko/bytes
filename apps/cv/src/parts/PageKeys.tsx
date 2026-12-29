'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const PageKeys = () => {
  const pathname = usePathname();

  const pageListJSX = pageList.map((page) => {
    return (
      <Link
        key = { page.href }
        aria-current = { pathname === page.href ? 'page' : undefined }
        aria-keyshortcuts = { page.hotkey }
        className = 'part-page'
        href = { page.href }
        onNavigate = { (event) => {
          if (pathname !== page.href) return;
          // the page he is on would fade into itself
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
