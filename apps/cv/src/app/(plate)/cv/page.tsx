import type { Metadata } from 'next';

import { Head } from '@/parts/Head';

export default function CvPage() {
  return (
    <main className = 'pt-[16px] pb-[72px] tight:pt-[14px] tight:pb-[56px]'>
      <Head />
    </main>
  );
}

export const metadata: Metadata = { title: 'CV' };
