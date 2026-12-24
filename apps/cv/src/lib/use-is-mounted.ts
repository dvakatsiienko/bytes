import { useSyncExternalStore } from 'react';

/** false on the server and in the first render, true once a script runs */
export const useIsMounted = () => {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
};
