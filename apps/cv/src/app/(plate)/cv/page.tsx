import type { Metadata } from 'next';

import { content } from '@/content';
import { Badges } from '@/parts/Badges';
import { EmailLine } from '@/parts/EmailLine';
import { Facts } from '@/parts/Facts';
import { Head } from '@/parts/Head';
import { linkIcons } from '@/parts/icons';
import { Job } from '@/parts/Job';
import { School } from '@/parts/School';
import { LinkName, OutLink, Words } from '@/parts/Words';

/** the last two places stand under the facts, as on his paper cv */
export default function CvPage() {
  const linkListJSX = content.links.map((link) => {
    const Icon = linkIcons[ link.label ];

    return (
      <li key = { link.url } className = 'part-address-line [&_svg]:p-[.65px]'>
        <OutLink href = { link.url }>
          <LinkName name = { link.label } url = { link.url } />
        </OutLink>
        { Icon && <Icon /> }
      </li>
    );
  });
  const jobListJSX = content.experience.map((job) => {
    return <Job key = { job.company } job = { job } />;
  });
  const earlierListJSX = content.earlier.map((job) => {
    return <Job key = { job.company } job = { job } />;
  });
  const skillListJSX = content.skills.map((skill) => {
    if ('tools' in skill)
      return <Badges key = { skill.tools[ 0 ] } tools = { skill.tools } />;

    return (
      <p
        key = { skill.label }
        className = 'part-prose text-[length:calc(8.4*var(--pt))]'>
        <b className = 'font-semibold'>{ skill.label }:</b> { skill.text }
      </p>
    );
  });
  const strengthListJSX = content.strengths.map((strength) => {
    return (
      <li key = { strength } className = 'not-first:mt-[calc(4.5*var(--pt))]'>
        <Words text = { strength } />
      </li>
    );
  });
  const schoolListJSX = content.education.map((school) => {
    return <School key = { school.institution } school = { school } />;
  });

  return (
    <main className = 'part-cv pt-[16px] pb-[72px] tight:pt-[14px] tight:pb-[56px] column:pt-[16px] column:pb-[44px]'>
      <div className = 'flex items-end justify-between column:flex-col column:items-start column:gap-[20px]'>
        <Head />
        <ul
          aria-label = 'Reach me'
          className = 'text-[length:calc(8.4*var(--pt))] leading-[1.62] column:leading-none'>
          <EmailLine email = { content.email } />
          { linkListJSX }
        </ul>
      </div>
      <div className = 'grid grid-cols-[minmax(0,1fr)_368px] gap-x-[var(--gap)] pt-[40px] tight:pt-[32px] narrow:grid-cols-[minmax(0,1fr)_312px] narrow:pt-[36px] column:block column:pt-[40px]'>
        <div className = 'column:[--air-over:76px]' data-side = 'main'>
          <section>
            { /* as wide as on the cover, so the same words break in the same places */ }
            <h2 className = 'part-chapter'>Me</h2>
            <p className = 'mt-[11px] max-w-[536px] text-[18px] leading-[1.5] tight:mt-[10px] tight:text-[17px] laptop:max-w-[calc(100cqi-2*var(--side)-2*var(--pad)-var(--gap)-var(--right))] narrow:max-w-[calc((100cqi-2*var(--side)-2*var(--pad)-var(--gap))/2.13)] column:mt-[11px] column:max-w-none column:text-[17px] tablet:max-w-[600px] tablet:text-[18px]'>
              { content.summary }
            </p>
          </section>
          <section>
            <h2 className = 'part-chapter'>Experience</h2>
            { jobListJSX }
          </section>
        </div>
        <div
          className = 'text-[length:calc(8.4*var(--pt))] leading-[1.5] [--air-over:76px] [--air-under:34px] column:relative column:mt-[76px] column:before:absolute column:before:inset-x-0 column:before:-top-[34px] column:before:h-[2px] column:before:bg-(image:--groove)'
          data-side = 'right'>
          <section>
            <h2 className = 'part-chapter'>Facts</h2>
            <Facts />
          </section>
          <section>
            <h2 className = 'part-chapter mb-[calc(8.25*var(--pt))]'>Skills</h2>
            <div className = 'grid gap-[calc(6*var(--pt))]'>{ skillListJSX }</div>
          </section>
          <section>
            <h2 className = 'part-chapter'>Strengths</h2>
            <ul className = 'part-prose part-bullets mt-[calc(9*var(--pt))] text-[length:calc(8.4*var(--pt))]'>
              { strengthListJSX }
            </ul>
          </section>
          <section>
            <h2 className = 'part-chapter'>Earlier</h2>
            { earlierListJSX }
          </section>
          <section>
            <h2 className = 'part-chapter'>Education</h2>
            { schoolListJSX }
          </section>
        </div>
      </div>
    </main>
  );
}

export const metadata: Metadata = { title: 'CV' };
