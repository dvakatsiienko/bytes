import type { Content } from '../../script/content-schema';
import { Logo } from './Logo';
import { OutLink, Words } from './Words';

/** one place he learned at */
export const School = (props: SchoolProps) => {
  const { school } = props;
  const logos = school.logos ?? [];
  const isMarked = logos.length > 1;

  const markListJSX = logos.map((file) => {
    return (
      <img
        key = { file }
        alt = { `${ school.institution } mark: ${ file.replace(/^\w+-|\.\w+$/g, '') }` }
        className = { `h-[calc(11.34*var(--pt))] w-auto dark:bg-ink ${ markCuts[ file ] ?? '' }` }
        loading = 'lazy'
        src = { `/logos/${ file }` }
      />
    );
  });

  return (
    <article className = 'part-school mt-[calc(14*var(--pt))] first-of-type:mt-[calc(9*var(--pt))]'>
      <p className = 'text-[length:calc(9*var(--pt))] leading-none font-bold'>
        { school.dates }
      </p>
      <h3 className = 'mt-[calc(5*var(--pt))] flex items-center gap-[calc(5*var(--pt))] leading-[1.35] font-normal'>
        { logos[ 0 ] && !isMarked && (
          <Logo file = { logos[ 0 ] } name = { school.institution } />
        ) }
        <span>
          <b className = 'font-bold'>
            { school.url ? (
              <OutLink href = { school.url }>{ school.institution }</OutLink>
            ) : (
              school.institution
            ) }
          </b>
          { school.note && (
            <>
              { ' ' }
              <i className = 'text-slash not-italic'>/</i> { school.title }
            </>
          ) }
        </span>
      </h3>
      <p className = 'part-note'>
        <Words text = { school.note ?? school.title } />
      </p>
      { isMarked && (
        <div className = 'mt-[calc(6*var(--pt))] grid justify-items-start'>
          { markListJSX }
        </div>
      ) }
    </article>
  );
};

/** a pale hair at the right edge of two files, seen on the dark plate only */
const markCuts: Record<string, string> = {
  'goit-qa.png':    'dark:[clip-path:inset(0_3.2px_0_0)]',
  'goit-start.png': 'dark:[clip-path:inset(0_5.2px_0_0)]',
};

interface SchoolProps {
  school: Content[ 'education' ][ number ];
}
