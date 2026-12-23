/** what is asked at once runs one after another, whatever became of the one before */
export const createTurns = () => {
  let turn: Promise<unknown> = Promise.resolve();

  return <T>(work: () => Promise<T>): Promise<T> => {
    const next = turn.then(work);
    turn = next.catch(() => undefined);

    return next;
  };
};
