import type { BlueprintPart } from '../wire/index.ts';
import { isByPlace } from './check.ts';
import type { Fault } from './check.ts';
import { faultsSeen } from './levels.ts';
import { GAPS } from './place-parts.ts';
import type { Pair } from './place-parts.ts';
import { routesOf } from './routes.ts';

/**
 * The narrowest gaps in which nothing reads badly and every arrow has room for its words where it runs best; where no gaps
 * give that, the ones in which the fewest arrows go a long way for them.
 */
export const inBestGaps = <Laid extends { blueprint: Parts }>(
  layAt: (gap: Pair) => Laid,
  {
    isHopeless = () => false,
    isOld = () => false,
    isOurs = () => true,
  }: {
    /** no other gaps would help */
    isHopeless?: (faults: readonly Fault[]) => boolean;
    /** it stood there before, so it is mended where that goes and stops nothing */
    isOld?:      (fault: Fault, laid: Laid) => boolean;
    isOurs?:     (fault: Fault, laid: Laid) => boolean;
  } = {},
): { faults: Fault[] } | { laid: Laid } => {
  // no gap makes a word shorter
  const isStuck = (all: readonly Fault[]) =>
    isHopeless(all) || all.some((one) => one.is === 'word too long');
  let best: { laid: Laid; loops: number } | undefined;
  let faults: Fault[] = [];
  let spare: Laid | undefined;

  for (const [ index, gap ] of GAPS.entries()) {
    const laid = layAt(gap);
    // each look routes all of it, and the last one has every level open
    let routes: ReturnType<typeof routesOf> = new Map();
    const found = faultsSeen(laid.blueprint, (seen) => {
      routes = routesOf(seen);

      return routes;
    })
      // an arrow whose end is gone says nothing about places
      .filter((one) => one.is !== 'with no end' && isOurs(one, laid));
    // a wider gap may still mend it
    const bad = found.filter((one) => !isByPlace(laid.blueprint, one));
    if (bad.length > 0) {
      const fresh = bad.filter((one) => !isOld(one, laid));
      if (fresh.length === 0) spare ??= laid;
      else faults = fresh;
      // each look at a large drawing takes seconds, and the server does nothing else then
      if (
        isStuck(fresh.length === 0 ? bad : fresh) ||
        routes.size * (index + 1) > MOST_ROUTED
      )
        break;
      continue;
    }
    const loops =
      [ ...routes.values() ].filter(({ isLoop }) => isLoop).length +
      MANY_ARROWS * (found.length - bad.length);
    if (!best || loops < best.loops) best = { laid, loops };
    if (
      loops === 0 ||
      (found.length === 0 && routes.size > MANY_ARROWS) ||
      routes.size * (index + 1) > MOST_ROUTED
    )
      break;
  }

  const laid = best?.laid ?? spare;

  return laid ? { laid } : { faults };
};
const MANY_ARROWS = 150;
/** so many arrows are laid in all, before it gives up on a drawing */
const MOST_ROUTED = 2000;

type Parts = ReadonlyMap<string, BlueprintPart>;
