'use client';

import { cva, cx } from 'cva';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const LinkActive = (props: NavLinksProps) => {
  const pathname = usePathname();

  return (
    <Link
      href = { props.href }
      className = { linkActiveCn({
        className: props.className,
        intent:    pathname === props.href ? 'active' : undefined,
      }) }>
      { props.children }
    </Link>
  );
};

const linkActiveCn = cva({
  base: cx(
    // TODO put into theme
    'grid h-full w-full items-center text-gray-500 dark:text-gray-400',
    'text-center font-semibold text-xs',
    'border-none',
  ),
  variants: {
    intent: {
      active: 'text-indigo-600 dark:text-link',
    },
  },
});

interface NavLinksProps extends React.PropsWithChildren {
  className?: string;
  href:       string;
}
