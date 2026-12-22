/** where a press stands among all presses of all tabs, as text that sorts: a clock set back never puts a new one before an old one */
export const placeAfter = (
  last: string | undefined,
  at: number,
  id: string,
) => {
  const [ time = 0, count = 0 ] = (last ?? '').split('-').map(Number);
  const isLater = at > time;

  return [
    String(isLater ? at : time).padStart(15, '0'),
    String(isLater ? 1 : count + 1).padStart(6, '0'),
    id,
  ].join('-');
};
