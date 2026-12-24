/**
 * a heavier record never comes to a visitor who asks for less data or less motion, or has colours of their own, where no
 * record is drawn
 */
export const isFrugal = () => {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean };
  };

  return (
    connection?.saveData ||
    matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)')
      .matches
  );
};

/** after `load`, in a quiet moment. safari has no idle callback: a second later there */
export const whenIdle = (run: () => void) => {
  const leaving = new AbortController();
  let cancel = () => {};
  const wait = () => {
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(run);
      cancel = () => cancelIdleCallback(id);
    } else {
      const id = setTimeout(run, 1000);
      cancel = () => clearTimeout(id);
    }
  };
  if (document.readyState === 'complete') wait();
  else addEventListener('load', wait, { once: true, signal: leaving.signal });

  return () => {
    leaving.abort();
    cancel();
  };
};
