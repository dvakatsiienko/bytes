import { isLevel } from '../wire/index.ts';
import type { CanvasPart } from '../wire/index.ts';
import { faultsOf } from './check.ts';
import type { Fault } from './check.ts';
import { faultsSeen, seenWith } from './levels.ts';
import { GAPS } from './place-parts.ts';
import type { Pair } from './place-parts.ts';
import { routesOf } from './routes.ts';

/**
 * The narrowest gaps in which nothing reads badly and every arrow has room for its words where it runs best; where no gaps
 * give that, the ones in which the fewest arrows go a long way for them.
 */
export const inBestGaps = <Laid extends { canvas: Parts }>(
  layAt: (gap: Pair) => Laid,
  {
    isHopeless = () => false,
    isOurs = () => true,
  }: {
    /** no other gaps would help */
    isHopeless?: (faults: readonly Fault[]) => boolean;
    isOurs?:     (fault: Fault, laid: Laid) => boolean;
  } = {},
): { faults: Fault[] } | { laid: Laid } => {
  let best: { laid: Laid; loops: number } | undefined;
  let faults: Fault[] = [];

  for (const [ index, gap ] of GAPS.entries()) {
    const laid = layAt(gap);
    const levels = [ ...laid.canvas ].flatMap(([ id, part ]) =>
      isLevel(part) ? [ id ] : [],
    );
    const routes = routesOf(seenWith(laid.canvas, new Set(levels)).parts);
    const found = (
      levels.length > 0
        ? faultsSeen(laid.canvas)
        : faultsOf(laid.canvas, routes)
    ).filter((one) => isOurs(one, laid));
    if (found.length > 0) {
      faults = found;
      // each look at a large drawing takes seconds, and the server does nothing else then
      if (isHopeless(found) || routes.size * (index + 1) > MOST_ROUTED) break;
      continue;
    }
    const loops = [ ...routes.values() ].filter(({ isLoop }) => isLoop).length;
    if (!best || loops < best.loops) best = { laid, loops };
    if (loops === 0 || routes.size > MANY_ARROWS) break;
  }

  return best ? { laid: best.laid } : { faults };
};
const MANY_ARROWS = 150;
/** so many arrows are laid in all, before it gives up on a drawing */
const MOST_ROUTED = 2000;

type Parts = ReadonlyMap<string, CanvasPart>;
