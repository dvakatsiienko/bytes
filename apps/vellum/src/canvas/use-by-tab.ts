import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

/** he came to it by the Tab key and no press of his mouse came after: `:focus-visible` is true too when a script gives the focus after any key */
export const useByTab = (ref: RefObject<HTMLElement | null>) => {
  const [ isByTab, setIsByTab ] = useState(false);
  useEffect(() => {
    const own = ref.current;
    if (!own) return;
    let isTabLast = false;
    const handleKey = ({ key }: KeyboardEvent) => {
      isTabLast = key === 'Tab';
    };
    const handlePress = () => {
      isTabLast = false;
      setIsByTab(false);
    };
    const handleFocus = () => {
      if (isTabLast) setIsByTab(true);
    };
    const handleBlur = () => {
      // in another window meanwhile it keeps the focus
      if (document.activeElement !== own) setIsByTab(false);
    };
    // from the browser's own bar the page hears the key go up alone
    const handleKeyUp = (event: KeyboardEvent) => {
      const { altKey, ctrlKey, key, metaKey, target } = event;
      if (key !== 'Tab' || altKey || ctrlKey || metaKey) return;
      if (!isTabLast && target === own) setIsByTab(true);
    };
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('pointerdown', handlePress, true);
    own.addEventListener('focus', handleFocus);
    own.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('pointerdown', handlePress, true);
      own.removeEventListener('focus', handleFocus);
      own.removeEventListener('blur', handleBlur);
    };
  }, [ ref ]);

  return isByTab;
};
