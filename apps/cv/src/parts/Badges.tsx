import type { CSSProperties } from 'react';

import { content } from '@/content';

/** his tools, each with the light of its kind */
export const Badges = (props: BadgesProps) => {
  const badgeListJSX = props.tools.map((tool) => {
    const kind = content.kinds[ tool ];
    const style =
      kind && ({ '--light': `var(--badge-${ kind })` } as CSSProperties);

    return (
      <li key = { tool } className = 'part-badge' style = { style }>
        { tool }
      </li>
    );
  });

  return <ul className = 'part-badges'>{ badgeListJSX }</ul>;
};

interface BadgesProps {
  tools: string[];
}
