import type { Metadata } from 'next';
import Link from 'next/link';

import { content } from '@/content';
import { glassKind, glassName } from '@/parts/glass-words';
import { Plate } from '@/parts/Plate';
import { TrackRecord } from '@/parts/TrackRecord';

export default function NotFoundPage() {
  return (
    <Plate>
      <main className = 'grid grid-cols-[minmax(0,1fr)_var(--right)] gap-x-[var(--gap)] pt-[16px] pb-[56px] tight:pt-[14px] column:block'>
        <div className = 'tight:pb-[42px] column:pb-0'>
          <h1 className = '-ml-[3px] text-[60px] leading-none font-extrabold tracking-[-.034em] whitespace-nowrap tight:text-[54px] narrow:text-[4.7cqi] column:-ml-[2px] column:text-[min(40px,10.3cqi)] tablet:text-[min(54px,8.6cqi)]'>
            No page here.
          </h1>
          <p className = 'mt-[20px] max-w-[460px] text-[18px] leading-[1.5]'>
            The address may be old or mistyped. The cover has who I&nbsp;am, my
            apps and how to reach me.
          </p>
          <p className = 'mt-[28px] flex'>
            <Link className = 'part-key' data-look = 'open' href = '/'>
              Open the cover
            </Link>
          </p>
        </div>
        <div className = 'h-[380px] column:mt-[36px] column:h-auto column:pb-[36px]'>
          <div className = 'part-display h-full column:h-[300px]'>
            <div className = 'part-glass' data-app = 'none'>
              <TrackRecord count = { content.apps.length } />
              <div aria-hidden className = 'part-ruler'>
                <i className = 'part-needle' />
              </div>
              <div className = 'mt-auto column:mb-[22px]'>
                <p className = { glassKind }>Nothing on this track</p>
                <p className = { glassName }>404</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </Plate>
  );
}

export const metadata: Metadata = { title: 'No page here' };
