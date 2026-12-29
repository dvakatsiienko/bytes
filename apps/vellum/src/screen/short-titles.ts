/**
 * Far out a screen has room for a word or two. Screens of one family begin alike,
 * «T1 merge · admin · night»: such a title loses the leading parts another one
 * shares, and keeps them where two would read the same without. One that begins
 * like no other, «T7 columns · busy day · light», is told by its first part.
 */
export const shortTitles = (titles: readonly string[]) => {
  const parts = titles.map((title) => title.split(SEPARATOR));
  const ends = parts.map((own, index) => {
    const shared = parts.map((other, at) =>
      at === index ? 0 : sharedCount(own, other),
    );

    const cut = Math.min(Math.max(0, ...shared), own.length - 1);
    if (cut === 0) return own[ 0 ] ?? '';

    // from the title itself, so what is left keeps its own marks between the parts
    return (titles[ index ] ?? '').slice(
      own
        .slice(0, cut)
        .reduce((at, part) => at + part.length + ' · '.length, 0),
    );
  });

  return titles.map((title, index) => {
    const end = ends[ index ] ?? title;

    return ends.filter((other) => other === end).length > 1 ? title : end;
  });
};

const sharedCount = (own: readonly string[], other: readonly string[]) => {
  const at = own.findIndex((part, index) => part !== other[ index ]);

  return at === -1 ? own.length : at;
};

const SEPARATOR = / [·—–|] /u;
