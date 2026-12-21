import { cn } from '@ui/kit/lib/utils';
import NextLink from 'next/link';

import { display } from '@/theme/fonts';

export const Breadcrumbs = (props: BreadcrumbsProps) => {
  const breadcrumbListJSX = props.breadcrumbList.map((breadcrumb, index) => (
    <li
      key = { breadcrumb.href }
      aria-current = { breadcrumb.active }
      className = { cn(breadcrumb.active ? 'text-ink' : 'text-ink-soft') }>
      <NextLink href = { breadcrumb.href }>{ breadcrumb.label }</NextLink>
      { index < props.breadcrumbList.length - 1 && (
        <span className = 'mx-3 inline-block'>/</span>
      ) }
    </li>
  ));

  return (
    <nav
      aria-label = 'Breadcrumb'
      className = 'mb-8 block border-b border-rule pb-4'>
      <ol
        className = { cn(
          display.className,
          'flex text-2xl tracking-tight md:text-3xl',
        ) }>
        { breadcrumbListJSX }
      </ol>
    </nav>
  );
};

interface BreadcrumbsProps {
  breadcrumbList: Breadcrumb[];
}

interface Breadcrumb {
  active?: boolean;
  href:    string;
  label:   string;
}
