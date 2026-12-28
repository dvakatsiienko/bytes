// a language's chain through a drag, as a pure step; ChainBoard runs it
import { move } from '@dnd-kit/helpers';

import type { Engine, Lang } from '@/api.ts';

// a card's id names its language: dnd-kit moves a card among the ids of one named list
export const cardId = (lang: Lang, engine: Engine) => `${ lang }:${ engine }`;

export const chainAfterDrag = (
  lang: Lang,
  chain: Engine[],
  event: Parameters<typeof move>[ 1 ],
): Engine[] => {
  const after = move(
    { [ lang ]: chain.map((engine) => cardId(lang, engine)) },
    event,
  );

  return (after[ lang ] ?? []).map((id) => id.slice(lang.length + 1) as Engine);
};

// the order moves while the card is carried, so a drop clear of the chain and of its cards is undone, as a cancel is
export const isDropUndone = (event: Drop, isOverChain: boolean) => {
  if (event.canceled) return true;
  // a key moves among the cards alone, and its point does not scroll with the page
  if (event.operation.activatorEvent?.type === 'keydown') return false;

  return !(isOverChain || event.operation.target);
};

interface Drop {
  canceled:  boolean;
  operation: {
    activatorEvent?: { type: string } | null;
    target:          { id: string | number } | null;
  };
}
