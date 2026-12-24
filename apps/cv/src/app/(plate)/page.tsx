import type { CSSProperties } from 'react';

import { MAIL_TO, shortUrl } from '@/lib/links';
import { getNow } from '@/lib/now';

import { content } from '@/content';
import { Address } from '@/parts/Address';
import { Display } from '@/parts/Display';
import { Head } from '@/parts/Head';
import { linkIcons, MailIcon } from '@/parts/icons';
import { TrySwitch } from '@/record/TrySwitch';

export default async function CoverPage() {
  const now = await getNow();

  const yearListJSX = now.years.map((year) => {
    return (
      <li key = { year.name }>
        <span className = 'block text-[30px] leading-none font-light tracking-[-.02em] whitespace-nowrap facts-tight:text-[27px]'>
          { year.count }
          { /* read and copied, not drawn: the gap is the margin's */ }
          <span className = 'text-[0px]'> </span>
          <small className = 'ml-[4px] text-[14px] font-medium tracking-normal text-quiet'>
            years
          </small>
        </span>
        <i
          aria-hidden
          className = 'part-years mt-[7px] mb-[9px]'
          style = {{ '--years': year.count } as CSSProperties}
        />
        <span className = 'block text-[15px] leading-none font-semibold facts-tight:text-[14px] facts-tight:leading-[1.25]'>
          { year.name }
        </span>
      </li>
    );
  });
  const linkListJSX = content.links.map((link) => {
    const Icon = linkIcons[ link.label ];

    return (
      <Address
        key = { link.url }
        copies = { link.url }
        href = { link.url }
        icon = { Icon && <Icon /> }
        label = { link.label }
        words = { shortUrl(link.url) }
      />
    );
  });

  return (
    <main>
      <div className = 'grid h-[540px] grid-cols-[minmax(0,1fr)_var(--right)] gap-x-[var(--gap)] pt-[16px] tight:h-auto tight:pt-[14px] column:block column:h-auto'>
        <div className = 'tight:pb-[42px]'>
          <Head />
          <section className = 'mt-[40px] tight:mt-[32px] narrow:mt-[36px] column:mt-[48px]'>
            <h2 className = 'text-[15px] leading-none font-semibold'>Me</h2>
            <p className = 'mt-[11px] text-[18px] leading-[1.5] tight:mt-[10px] tight:text-[17px] column:text-[17px] tablet:max-w-[600px] tablet:text-[18px]'>
              { content.summary }
            </p>
          </section>
          <section className = 'mt-[36px] tight:mt-[26px] narrow:mt-[28px]'>
            <h2 className = 'text-[15px] leading-none font-semibold'>Mission</h2>
            <p className = 'mt-[11px] text-[18px] leading-[1.5] text-balance tight:mt-[10px] tight:text-[17px] column:text-[17px] tablet:max-w-[600px] tablet:text-[18px]'>
              { content.mission }
            </p>
          </section>
        </div>
        <Display apps = { content.apps } kinds = { content.kinds } />
        { process.env.VERCEL_ENV === 'preview' && <TrySwitch /> }
      </div>
      <div aria-hidden className = 'part-cut' />
      <div className = 'grid grid-cols-[minmax(0,1fr)_var(--right)] gap-x-[var(--gap)] pt-[41px] pb-[27px] tight:pt-[28px] tight:pb-[24px] column:block column:pt-[30px] column:pb-[22px]'>
        <section aria-label = 'Facts'>
          <ul className = 'grid grid-cols-[168px_repeat(4,92px)] content-start items-start tight:grid-cols-[minmax(0,1.75fr)_repeat(4,minmax(0,1fr))] narrow:grid-cols-[repeat(3,1fr)_auto] column:grid-cols-[repeat(3,1fr)_auto] facts-tight:grid-cols-[minmax(0,1.28fr)_repeat(4,minmax(0,1fr))]'>
            <li className = 'narrow:col-span-full narrow:mb-[26px] narrow:flex narrow:items-baseline narrow:justify-between column:col-span-full column:mb-[26px] column:flex column:items-baseline column:justify-between'>
              <span className = '-ml-[2px] block text-[30px] leading-none font-light tracking-[-.02em] whitespace-nowrap facts-tight:text-[27px]'>
                { content.place.country }
              </span>
              <span className = 'mt-[25px] block text-[15px] leading-none font-semibold narrow:mt-0 column:mt-0 facts-tight:text-[14px] facts-tight:leading-[1.25]'>
                { now.place }
              </span>
            </li>
            { yearListJSX }
          </ul>
        </section>
        <section
          aria-label = 'Reach me'
          className = '-mt-[6px] grid grid-cols-[302px_1fr] items-center gap-x-[10px] gap-y-[14px] tight:grid-cols-[298px_1fr] tight:gap-x-[8px] tight:gap-y-[10px] narrow:grid-cols-1 narrow:gap-[4px] column:mt-[32px] column:grid-cols-1 column:gap-[4px] tablet-wide:grid-cols-2 tablet-wide:gap-x-[14px] tablet-wide:gap-y-[10px]'>
          <div className = 'narrow:mb-[8px] column:mb-[10px] tablet-wide:mb-0'>
            <Address
              copies = { content.email }
              hotkey = 'E'
              href = { MAIL_TO }
              label = 'Email'
              look = 'red'
              words = { content.email }
              icon = {
                <span className = 'part-sign'>
                  <MailIcon />
                  <kbd aria-hidden className = 'part-cap'>
                    E
                  </kbd>
                </span>
              }
            />
          </div>
          { linkListJSX }
        </section>
      </div>
    </main>
  );
}
