import { useState } from 'react';

/**
 * A first read that failed is tried again, and the library calls that one the first anew: its fault stands till there is an
 * answer, or the page goes blank for a frame at every try.
 */
export const useFirstRead = (
  name: string,
  { error, errorUpdateCount, isPending }: Read,
): Pick<Read, 'error' | 'isPending'> => {
  const [ last, setLast ] = useState({ error, name });
  if (error && error !== last.error) setLast({ error, name });
  // he can be on another one by now, whose fault it is not
  const isAgain = isPending && errorUpdateCount > 0 && last.name === name;

  return isAgain && last.error
    ? { error: last.error, isPending: false }
    : { error, isPending };
};

interface Read {
  error:            Error | null;
  /** how often this very drawing or design could not be read */
  errorUpdateCount: number;
  isPending:        boolean;
}
