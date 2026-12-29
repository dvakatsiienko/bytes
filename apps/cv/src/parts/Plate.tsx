import { PDF_PATH } from '@/lib/links';

import { FadePress } from './FadePress';
import { FirstMoment } from './FirstMoment';
import { Hotkeys } from './Hotkeys';
import { PageKeys } from './PageKeys';
import { ThemeSwitch } from './ThemeSwitch';

/** the block every page stands on, and the one bar over them */
export const Plate = (props: React.PropsWithChildren) => {
  return (
    <div className = 'part-frame'>
      <div className = 'part-plate'>
        <i aria-hidden className = 'part-strip' />
        <header className = 'part-bar'>
          <PageKeys />
          <span className = 'flex-1' />
          <Hotkeys />
          <ThemeSwitch />
          <a
            download
            aria-keyshortcuts = 'G'
            className = 'part-key'
            data-look = 'pdf'
            href = { PDF_PATH }>
            Get the PDF
            <kbd aria-hidden className = 'part-cap'>
              G
            </kbd>
          </a>
        </header>
        { props.children }
        <FirstMoment />
        <FadePress />
      </div>
    </div>
  );
};
