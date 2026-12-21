import { cx } from 'cva';

import { ExternalLinkSvg } from './icons/ExternalLinkSvg';

export const ExternalLink = (props: ExternalLinkProps) => {
  return (
    <a
      href = { props.href ?? '#' }
      rel = 'noreferrer noopener'
      target = '_blank'
      className = { cx(
        'relative inline-flex items-center gap-0.5',
        props.className,
      ) }>
      { props.children }
      <ExternalLinkSvg className = 'mb-2 inline-flex size-2.5 fill-current' />
    </a>
  );
};

interface ExternalLinkProps extends React.PropsWithChildren {
  className?: string;
  href?:      string;
}
