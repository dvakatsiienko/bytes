import type { Metadata } from 'next';
import Link from 'next/link';

import { content } from '@/content';
import { Plate } from '@/parts/Plate';
import { TrackRecord } from '@/parts/TrackRecord';

export default function NotFoundPage() {
  return (
    <Plate>
      <main className = 'part-lost'>
        <h1 className = '-ml-[3px] text-[60px] leading-[1.04] font-extrabold tracking-[-.034em] text-balance tight:text-[54px] narrow:text-[4.7cqi] column:-ml-[2px] column:text-[min(40px,10.3cqi)] tablet:text-[min(54px,8.6cqi)]'>
          You may have reached aliens here.
        </h1>
        <p className = 'mt-[16px] max-w-[600px] text-[18px] leading-[1.5] column:text-[17px] tablet:text-[18px]'>
          The cover has who I am, my apps and how to reach me.
        </p>
        <div className = 'part-landing'>
          <div aria-hidden className = 'part-saucer'>
            <div className = 'part-saucer-disc'>
              <TrackRecord count = { content.apps.length } />
            </div>
          </div>
          <i aria-hidden className = 'part-beam' />
          <Link className = 'part-key' data-look = 'open' href = '/'>
            Return
          </Link>
        </div>
      </main>
    </Plate>
  );
}

export const metadata: Metadata = { title: 'No page here' };
