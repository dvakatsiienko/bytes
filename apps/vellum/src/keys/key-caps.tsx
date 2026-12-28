import type { ReactNode } from 'react';
import { Kbd } from '@ui/kit/components/kbd';
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CornerDownLeftIcon,
} from 'lucide-react';

import { capsOf } from '@/keys/table.ts';
import type { KeyAct } from '@/keys/table.ts';

/** the key of an act as it stands on a button, a cap each */
export const KeyCaps = (props: { isDrawing?: boolean; of: KeyAct }) => {
  return <Caps caps = { capsOf(props.of, props.isDrawing) } />;
};

export const Caps = (props: { caps: readonly string[] }) => {
  return props.caps.map((cap) => {
    return <Kbd key = { cap }>{ DRAWN[ cap ] ?? cap }</Kbd>;
  });
};

/** the four arrows are one key here: which of them is his to choose */
const DRAWN: Record<string, ReactNode> = {
  '⏎':    <CornerDownLeftIcon aria-label = 'enter' />,
  arrows: (
    <span className = 'flex gap-0.5'>
      <span className = 'sr-only'>arrow keys</span>
      <ArrowLeftIcon />
      <ArrowUpIcon />
      <ArrowDownIcon />
      <ArrowRightIcon />
    </span>
  ),
};
