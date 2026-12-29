import type { BlueprintOutline } from '../../wire/index.ts';

/** a drawing by its shapes, their colours and its arrows, as large as the well has room for; an empty one leaves the well empty */
export const DrawingPicture = (props: { outline: BlueprintOutline }) => {
  const { shapes, ways } = props.outline;
  const shapeListJSX = shapes.map(
    ({ at: [ x, y, w, h ], colour, kind, round }, index) => {
      if (kind === 'circle')
        return (
          <ellipse
            key = { index }
            className = 'sketch-shape'
            cx = { x + w / 2 }
            cy = { y + h / 2 }
            data-colour = { colour }
            rx = { w / 2 }
            ry = { h / 2 }
          />
        );
      // words with no ground of their own: a bar where they stand
      if (kind === 'text')
        return (
          <rect
            key = { index }
            className = 'sketch-words'
            data-colour = { colour }
            height = { h * WORDS }
            rx = { (h * WORDS) / 2 }
            width = { w }
            x = { x }
            y = { y + (h * (1 - WORDS)) / 2 }
          />
        );

      return (
        <rect
          key = { index }
          className = { kind === 'section' ? 'sketch-section' : 'sketch-shape' }
          data-colour = { colour }
          height = { h }
          rx = { round }
          width = { w }
          x = { x }
          y = { y }
        />
      );
    },
  );
  const wayListJSX = ways.map(({ colour, corners }, index) => {
    return (
      <polyline
        key = { index }
        className = 'sketch-way'
        data-colour = { colour }
        points = { corners.map((corner) => corner.join()).join(' ') }
      />
    );
  });

  return (
    <div className = 'well h-44 overflow-hidden rounded-2xl p-4'>
      { shapes.length > 0 ? (
        <svg
          aria-hidden
          className = 'size-full'
          viewBox = { frameOf(props.outline).join(' ') }>
          { shapeListJSX }
          { wayListJSX }
        </svg>
      ) : null }
    </div>
  );
};

/** how much of its height the bar for words takes */
const WORDS = 0.4;

/** all of it, and no closer than this: one small box is no picture */
const LEAST = [ 640, 380 ] as const;
const frameOf = ({ shapes, ways }: BlueprintOutline) => {
  const spots = [
    ...shapes.flatMap(({ at: [ x, y, w, h ] }) => [
      [ x, y ] as const,
      [ x + w, y + h ] as const,
    ]),
    ...ways.flatMap(({ corners }) => corners),
  ];
  const [[ left, wide ], [ top, high ]] = ([ 0, 1 ] as const).map((axis) => {
    const all = spots.map((spot) => spot[ axis ]);
    const from = all.reduce((a, b) => Math.min(a, b), Infinity);
    const long = all.reduce((a, b) => Math.max(a, b), -Infinity) - from;
    const room = Math.max(long, LEAST[ axis ]);

    return [ from - (room - long) / 2, room ];
  }) as [[number, number], [number, number]];

  return [ left, top, wide, high ];
};
