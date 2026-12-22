export const clockOf = (at: string) =>
  new Date(at).toLocaleTimeString([], {
    hour:      '2-digit',
    hourCycle: 'h23',
    minute:    '2-digit',
  });
