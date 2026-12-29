import { QueryClient } from '@tanstack/react-query';

/** what the server said last, of every design and drawing. Only a read writes here, never a press */
export const queryClient = new QueryClient();

/** a design, or a blueprint by its home */
export const homeKey = (home: string) => [ 'home', home ] as const;

/**
 * The page counts its own steps: a read has the number it was asked for with, a press the one it left the browser with. A
 * press leaves once the server answered it, whichever tab sent it, so a read with a later number holds it.
 */
let steps = 0;
export const nextStep = () => {
  steps += 1;

  return steps;
};

/** a read with its number in its own data, so the page never draws the one without the other */
export type Numbered<View> = View & { asked: number };
export const numbered = async <View extends object>(
  read: () => Promise<View>,
): Promise<Numbered<View>> => {
  const asked = nextStep();

  return { ...(await read()), asked };
};

export const homeReads = {
  /** asks the server now; one under way is dropped with its answer */
  again: async (home: string) => {
    const queryKey = homeKey(home);
    const isFirst = queryClient.getQueryData(queryKey) === undefined;
    await queryClient.invalidateQueries({ queryKey });
    // the very first one is joined and not dropped, and may be older than what asks here
    if (isFirst) await queryClient.invalidateQueries({ queryKey });
  },
  /** the number of the read the page shows; past all of them when nobody asked for it here, for a read to come is later than now */
  last: (home: string) => {
    const state = queryClient.getQueryState<Numbered<object>>(homeKey(home));

    return state ? (state.data?.asked ?? 0) : Number.POSITIVE_INFINITY;
  },
  /** which drawing this page shows there, for its name can be another's later */
  storeId: (home: string) =>
    queryClient.getQueryData<{ storeId?: string }>(homeKey(home))?.storeId,
};
