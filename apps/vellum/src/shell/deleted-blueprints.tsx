import { useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { ChevronDownIcon } from 'lucide-react';

import type { DeletedBlueprint } from '../../wire/index.ts';
import { sayDeleted } from '../../wire/index.ts';
import { isWithinDays } from '@/clock';
import { giveBack } from '@/shell/give-back.ts';
import { useOffers } from '@/undo';

/** under the list: what he deleted lately, and the way back of each; more than one is a number until he opens it */
export const DeletedBlueprints = (props: {
  deleted: readonly DeletedBlueprint[];
  onBack:  (name: string) => void;
}) => {
  const offers = useOffers();
  const [ isOpen, setIsOpen ] = useState(false);
  const lately = props.deleted.filter(
    ({ at, undoes }) =>
      isWithinDays(at, 7) &&
      // its undo line says the same
      !offers.some(({ about }) => about === undoes),
  );
  const [ first ] = lately;
  if (!first) return null;
  if (lately.length === 1)
    return (
      <div data-deleted className = { LINE }>
        <span className = 'min-w-0 wrap-anywhere'>{ sayDeleted(first.name) }</span>
        <GiveBack deleted = { first } onBack = { props.onBack } />
      </div>
    );
  const deletedListJSX = lately.map((one) => {
    return (
      <li
        key = { one.undoes }
        className = 'col-span-2 grid grid-cols-subgrid items-center'>
        <span className = 'min-w-0 wrap-anywhere'>{ one.name }</span>
        <GiveBack deleted = { one } onBack = { props.onBack } />
      </li>
    );
  });

  return (
    <div
      data-deleted
      className = 'flex flex-col items-start gap-1 text-sm text-desk-ink'>
      <Button
        aria-expanded = { isOpen }
        className = 'group/deleted -ml-3 h-8 gap-1.5 rounded-xl px-3 text-desk-ink tabular-nums'
        size = 'sm'
        variant = 'ghost'
        onClick = { () => setIsOpen(!isOpen) }>
        { lately.length } deleted
        <ChevronDownIcon
          aria-hidden
          className = 'transition-transform duration-150 group-aria-expanded/deleted:rotate-180'
        />
      </Button>
      { isOpen ? (
        <ul className = 'grid grid-cols-[auto_auto] gap-x-3 gap-y-1'>
          { deletedListJSX }
        </ul>
      ) : null }
    </div>
  );
};

/** the way back of one, wherever its name stands in his way */
export const GiveBack = (props: {
  deleted: DeletedBlueprint;
  onBack:  (name: string) => void;
}) => {
  const { name, undoes } = props.deleted;
  const [ isBusy, setIsBusy ] = useState(false);

  return (
    <Button
      aria-label = { `give back ${ name }` }
      className = 'key h-8 shrink-0 rounded-xl px-3 [@media(hover:none)]:h-11'
      disabled = { isBusy }
      size = 'sm'
      type = 'button'
      variant = 'ghost'
      onClick = { () => {
        setIsBusy(true);
        void giveBack(name, undoes, () => props.onBack(name)).then(() =>
          setIsBusy(false),
        );
      } }>
      give back
    </Button>
  );
};

const LINE = 'arrive flex items-center gap-2 text-sm text-desk-ink';
