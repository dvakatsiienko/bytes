import { cacheLife } from 'next/cache';

import { content } from '@/content';

const KYIV = 'Europe/Kyiv';

/** what moves by itself: the full years with each tool and the UTC offset. made anew when Kyiv's day or its clock changes */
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
  // past the change no visitor gets the old numbers; an `expire` under five minutes would make the pages dynamic
  cacheLife({ expire: revalidate + 600, revalidate });

  return {
    place: `${ content.place.city }, UTC${ utcOffset(now) }, ${ content.place.mode }`,
    years: content.years.map(({ name, since }) => {
      return { count: fullYears(since, now.toPlainDate()), name };
    }),
  };
};

/** a year counts only once it has passed */
const fullYears = (since: string, today: Temporal.PlainDate) => {
  return Temporal.PlainDate.from(since).until(today, { largestUnit: 'years' })
    .years;
};

/** «+2», and «+3» in summer */
const utcOffset = (now: Temporal.ZonedDateTime) => {
  const hours = now.offsetNanoseconds / 3_600_000_000_000;

  return hours < 0 ? String(hours) : `+${ hours }`;
};
