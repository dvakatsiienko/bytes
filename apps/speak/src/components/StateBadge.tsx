import type { Health, State } from '@/api.ts';

// state by word and border, never by colour alone
export const StateBadge = (props: StateBadgeProps) => {
  const state = props.state?.state;
  const until = props.state?.until
    ? ` until ${new Date(props.state.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : '';

  return (
    <span
      className={`rounded border border-current px-2 text-sm ${(state && stateColour[state]) ?? 'text-muted-foreground'}`}
      title={props.state?.note && quotaTitle(props.state.note)}>
      {state ?? 'unknown'}
      {until}
    </span>
  );
};

/* Helpers */
const stateColour: Record<State, string> = {
  benched: 'text-warn',
  live: 'text-ok',
  'no key': 'text-destructive',
  // a waiting state, not an error: the chain already skips it, so it reads quiet
  'no quota': 'text-muted-foreground',
};

// the daemon's probe writes «3 of 10000 credits left, refills 30 Oct» — already the lead. a refusal reads
// «You have 14 credits remaining, while 22 …»: its number leads, the provider's words follow
const probeNote = /^\d+ of \d+ credits left/u;
const refusalNote = /have (?<left>\d+) credits? remaining/u;

const quotaTitle = (note: string) => {
  if (probeNote.test(note)) return `${note} — the chain skips it until then`;
  const left = note.match(refusalNote)?.groups?.left;
  const lead = left === undefined ? 'out of quota' : `${left} credits left`;
  return `${lead} — the chain skips it until they return. ${note}`;
};

/* Types */
interface StateBadgeProps {
  state?: Health;
}
