/** Sony and Steam answer in one or two seconds; past this they are not going to. */
const CALL_LIMIT_MS = 8000;

/**
 * Neither service's client takes an abort signal, so a stuck call is left
 * behind rather than cancelled: whoever asked gets a named error in time.
 */
export const timeLimit = async <T>(
  name: string,
  asked: Promise<T>,
): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () =>
        reject(new Error(`${ name } did not answer in ${ CALL_LIMIT_MS / 1000 }s`)),
      CALL_LIMIT_MS,
    );
  });

  try {
    return await Promise.race([ asked, late ]);
  } finally {
    clearTimeout(timer);
  }
};
