import { LANGS } from '@/api.ts';

// the capsule on top: home, the language links, the daemon's health and a stop for whatever plays
export const Header = (props: HeaderProps) => {
  const langLinkListJSX = LANGS.map(([lang, title]) => {
    return (
      <li key={lang}>
        <a
          className='block rounded-full px-3 py-1 text-sm text-pill-muted no-underline hover:bg-pill-hover hover:text-pill-ink'
          href={`#col-${lang}`}>
          {title}
        </a>
      </li>
    );
  });

  return (
    <div className='sticky top-3 z-30 mx-auto mt-3 max-w-[1280px] px-4'>
      <header className={capsuleClass}>
        <h1 className='m-0 text-lg'>
          <a
            className='flex items-center gap-2 rounded-full font-bold text-pill-ink no-underline hover:text-white'
            href='/'
            // one page: home is the top of it, with the #column anchor dropped — never a reload,
            // which would throw away unsaved edits
            onClick={(event) => {
              event.preventDefault();
              history.pushState(null, '', '/');
              window.scrollTo({
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                  ? 'instant'
                  : 'smooth',
                top: 0,
              });
            }}>
            <MeterMark />
            speak
          </a>
        </h1>
        <nav aria-label='languages'>
          <ul className='m-0 flex list-none gap-1 p-0'>{langLinkListJSX}</ul>
        </nav>
        <span className='flex-1' />
        <span className='select-text text-sm text-pill-muted'>
          {props.health}
        </span>
        <button
          className={pillButtonClass}
          onClick={props.onStop}
          type='button'>
          ■ stop
        </button>
      </header>
    </div>
  );
};

// the pill's meter as a still mark: five bars, centre-heavy, in the live indigo
const MeterMark = () => {
  const barListJSX = [0.35, 0.65, 1, 0.65, 0.35].map((height, index) => {
    return (
      <rect
        fill='var(--color-pill-accent)'
        height={16 * height}
        key={index}
        rx='1.25'
        width='2.5'
        x={3 + index * 4}
        y={12 - 8 * height}
      />
    );
  });
  return (
    <svg aria-hidden='true' className='size-6' viewBox='0 0 24 24'>
      {barListJSX}
    </svg>
  );
};

/* Styles */
// the pill's capsule: dark glass in both themes, a hairline of white, its own ink
const capsuleClass =
  'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[22px] border border-pill-line bg-pill/95 px-3 py-1.5 text-pill-ink shadow-lg';

export const pillButtonClass =
  'h-8 rounded-full border border-pill-line px-3.5 text-sm text-pill-ink hover:bg-pill-hover disabled:opacity-50';

/* Types */
interface HeaderProps {
  health: string;
  onStop: () => void;
}
