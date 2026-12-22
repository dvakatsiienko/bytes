/**
 * Boards of one family begin alike, «T1 merge · admin · night», and far out only
 * the end has room. Each title loses the leading parts another one shares, and
 * keeps them where two would read the same without.
 */
export const shortTitles = (titles: readonly string[]) => {
  const parts = titles.map((title) => title.split(SEPARATOR));
  const ends = parts.map((own, index) => {
    const shared = parts.map((other, at) =>
      at === index ? 0 : sharedCount(own, other),
    );

    // cut from the title itself, so what is left keeps its own marks between the parts
    return (titles[ index ] ?? '').slice(
      own
        .slice(0, Math.min(Math.max(0, ...shared), own.length - 1))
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
