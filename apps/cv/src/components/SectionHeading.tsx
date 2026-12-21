import { cva, cx, type VariantProps } from 'cva';
import { cn } from '@ui/kit/lib/utils';

export function SectionHeading(props: SectionHeadingProps) {
  const { accentColor = 'sky', text, className, id } = props;

  return (
    <h3
      id = { id }
      className = { cx(
        'col-span-2 flex select-none items-center gap-x-1.5 font-geist-mono',
        className,
      ) }>
      <b className = { cn(accentCn({ accentColor })) } />
      { text }
    </h3>
  );
}

const accentCn = cva({
  base:     'block h-1.5 w-3.5 rounded-full bg-link',
  variants: {
    accentColor: {
      cyan:    'bg-cyan-600',
      emerald: 'bg-emerald-600',
      lime:    'bg-lime-600',
      orange:  'bg-orange-600',
      purple:  'bg-purple-600',
      sky:     'bg-sky-600',
      violet:  'bg-violet-600',
    },
  },
});

type AccentCn = VariantProps<typeof accentCn>;

interface SectionHeadingProps extends AccentCn {
  className?: string;
  id?:        string;
  text:       string;
}
