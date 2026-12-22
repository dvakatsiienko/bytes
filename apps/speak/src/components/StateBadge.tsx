import type { Health, State } from '@/api.ts';

// state by word and border, never by colour alone; when a resting engine returns is its card's line to say
export const StateBadge = (props: StateBadgeProps) => {
  const state = props.state?.state;

  return (
    <span
      className = { `shrink-0 rounded border border-current px-2 text-sm leading-5 whitespace-nowrap ${ (state && stateColour[ state ]) ?? 'text-muted-foreground' }` }
      title = {
        state === 'no quota' && props.state?.note
          ? quotaTitle(props.state.note)
          : props.state?.note
      }>
      { state ?? 'unknown' }
    </span>
  );
};

const stateColour: Record<State, string> = {
  // waiting states, not errors: the chain already skips them, so they read quiet, never red or amber
  benched:    'text-muted-foreground',
  live:       'text-ok',
  'no key':   'text-destructive',
  'no quota': 'text-muted-foreground',
};

// the daemon's probe writes «3 of 10000 credits left, refills 30 Oct» — already the lead. a refusal reads
// «You have 14 credits remaining, while 22 …»: its number leads, the provider's words follow
const probeNote = /^\d+ of \d+ credits left/u;
const refusalNote = /have (?<left>\d+) credits? remaining/u;

const quotaTitle = (note: string) => {
  if (probeNote.test(note)) return `${ note } — the chain skips it until then`;
  const left = note.match(refusalNote)?.groups?.left;
  const lead = left === undefined ? 'out of quota' : `${ left } credits left`;

  return `${ lead } — the chain skips it until they return. ${ note }`;
};

interface StateBadgeProps {
  state?: Health | undefined;
}
