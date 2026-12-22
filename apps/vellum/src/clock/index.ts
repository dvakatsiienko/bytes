/** the hour, for what happened in the round he is in */
export const clockOf = (at: string) =>
  new Date(at).toLocaleTimeString([], {
    hour:      '2-digit',
    hourCycle: 'h23',
    minute:    '2-digit',
  });

/** what can outlive its day says its date too */
export const timeOf = (at: string) => {
  const date = new Date(at);

  return date.toDateString() === new Date().toDateString()
    ? clockOf(at)
    : `${ date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) } ${ clockOf(at) }`;
};
