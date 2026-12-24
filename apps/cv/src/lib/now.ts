import { cacheLife } from 'next/cache';

import { countNow, KYIV } from './years';
import { content } from '@/content';

/** what moves by itself, made anew when Kyiv's day or its clock changes */
export const getNow = async () => {
  'use cache';
  const now = Temporal.Now.zonedDateTimeISO(KYIV);
  const changeList = [
    now.startOfDay().add({ days: 1 }),
    now.getTimeZoneTransition('next'),
  ].filter((change) => change !== null);
  const secondsLeft = Math.min(
    ...changeList.map((change) =>
      Math.ceil(now.until(change).total('seconds')),
    ),
  );
  const revalidate = Math.max(60, secondsLeft);
  // the old numbers live ten minutes past the change at most; an `expire` under five would make the pages dynamic
  cacheLife({ expire: revalidate + 600, revalidate });

  return countNow(content, now);
};
