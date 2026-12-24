import type { Content } from '../../script/content-schema';

/** what moves by itself, for one moment of Kyiv's clock: the full years with each tool and the UTC offset */
export const countNow = (
  { place, years }: Pick<Content, 'place' | 'years'>,
  now: Temporal.ZonedDateTime,
) => {
  return {
    place: `${ place.city }, UTC${ utcOffset(now) }, ${ place.mode }`,
    years: years.map(({ name, since }) => {
      return { count: fullYears(since, now.toPlainDate()), name };
    }),
  };
};

export const KYIV = 'Europe/Kyiv';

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
