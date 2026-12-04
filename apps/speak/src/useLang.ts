import { useEffect, useState } from 'react';

import { LANGS, type Lang } from '@/api.ts';

// one language per page, named by the path (`/uk`); `/` is english. a tab moves through history, never a reload,
// which would throw away unsaved edits
export const useLang = () => {
  const [lang, setLang] = useState(langOf(location.pathname));
  useEffect(() => {
    const read = () => setLang(langOf(location.pathname));
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);

  const go = (next: Lang) => {
    history.pushState(null, '', pathOf(next));
    setLang(next);
    document.querySelector('[data-page-scroll]')?.scrollTo({ top: 0 });
  };
  return { go, lang };
};

export const pathOf = (lang: Lang) => (lang === 'en' ? '/' : `/${lang}`);

/* Helpers */
const langOf = (path: string): Lang =>
  LANGS.find(([lang]) => path === `/${lang}`)?.[0] ?? 'en';
