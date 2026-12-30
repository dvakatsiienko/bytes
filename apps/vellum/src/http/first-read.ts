import { useState } from 'react';

/**
 * A first read that failed is tried again, and the library calls that one the first anew: its fault stands till there is an
 * answer, or the page goes blank for a frame at every try.
 */
export const useFirstRead = ({
  error,
  errorUpdateCount,
  isPending,
}: Read): Pick<Read, 'error' | 'isPending'> => {
  const [ last, setLast ] = useState(error);
  if (error && error !== last) setLast(error);
  const isAgain = isPending && errorUpdateCount > 0 && last !== null;

  return isAgain ? { error: last, isPending: false } : { error, isPending };
};

interface Read {
  error:            Error | null;
  /** how often this very drawing or design could not be read */
  errorUpdateCount: number;
  isPending:        boolean;
}
