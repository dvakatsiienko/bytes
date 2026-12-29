import type { CommentView } from '../../wire/index.ts';

/** the hour, for what happened in the round he is in */
export const clockOf = (at: string) =>
  new Date(at).toLocaleTimeString([], {
    hour:      '2-digit',
    hourCycle: 'h23',
    minute:    '2-digit',
  });

/** the whole of it, for a hover */
export const wholeTimeOf = (at: string) =>
  `${ new Date(at).toLocaleDateString('en-GB', { dateStyle: 'full' }) }, ${ clockOf(at) }`;

/** its day, for what stays so for long; of another year with that */
export const dayOf = (at: number) => {
  const date = new Date(at);

  return date.toLocaleDateString('en-GB', {
    day:   'numeric',
    month: 'short',
    ...(date.getFullYear() === new Date().getFullYear()
      ? {}
      : { year: 'numeric' }),
  });
};

/** what can outlive its day says its date too */
export const timeOf = (at: string) => {
  const date = new Date(at);

  return date.toDateString() === new Date().toDateString()
    ? clockOf(at)
    : `${ dayOf(date.getTime()) } ${ clockOf(at) }`;
};

/** how long the first claim on a comment still holds: no file changes when it lapses */
export const nextLapse = (comments: readonly CommentView[]) => {
  const ends = comments.flatMap(({ claim }) =>
    claim ? [ Date.parse(claim.until) ] : [],
  );

  return ends.length > 0
    ? Math.max(1000, Math.min(...ends) - Date.now() + 500)
    : false;
};
