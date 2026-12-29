import { Button } from '@ui/kit/components/button';

import type { DeletedBlueprint } from '../../wire/index.ts';
import { giveBack } from '@/shell/give-back.ts';

/** why a name can't be, and when a deleted one has it, both ways out */
export const WhyNoName = (props: {
  gone:        DeletedBlueprint | undefined;
  id:          string;
  onBack:      (name: string) => void;
  onRenameOld: OnRenameOld;
  why:         string | undefined;
}) => {
  return (
    <div className = 'flex flex-wrap items-center gap-2 not-has-[output:not(:empty)]:hidden'>
      <output
        className = 'w-full text-sm wrap-anywhere text-destructive'
        id = { props.id }>
        { props.why }
      </output>
      { props.gone ? (
        <>
          <GiveBack deleted = { props.gone } onBack = { props.onBack } />
          <RenameOld deleted = { props.gone } onRename = { props.onRenameOld } />
        </>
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

  return (
    <Button
      aria-label = { `give back ${ name }` }
      className = { KEY }
      size = 'sm'
      type = 'button'
      variant = 'ghost'
      // it is off the list at once, and this button with it
      onClick = { () =>
        void giveBack(name, undoes, () => props.onBack(name), true)
      }>
      give back
    </Button>
  );
};

/** the other way out: its line in the archive opens */
const RenameOld = (props: {
  deleted:  DeletedBlueprint;
  onRename: OnRenameOld;
}) => {
  return (
    <Button
      className = { KEY }
      size = 'sm'
      type = 'button'
      variant = 'ghost'
      onClick = { ({ currentTarget }) =>
        props.onRename(
          props.deleted,
          currentTarget.closest('li')?.querySelector('input') ?? null,
        )
      }>
      rename the old one
    </Button>
  );
};

export const KEY = 'key h-8 shrink-0 rounded-xl px-3 [@media(hover:none)]:h-11';

/** `line` is where he typed the name, and where he goes on once it is free */
export type OnRenameOld = (
  deleted: DeletedBlueprint,
  line: HTMLElement | null,
) => void;
