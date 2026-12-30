import { useMemo } from 'react';
import { useViewportStore, ViewportPortal } from '@xyflow/react';
import { cn } from 'cn';

import { isArrow, isLoose } from '../../wire/index.ts';
import type { End, HeldEnd } from '@/blueprint/arrow-ends.ts';
import { onTop, SHEET } from '@/blueprint/heights.ts';
import type { Point } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';

/** what he takes the picked arrow by, one at each end: as large in the window at every zoom, and none for a finger, which moves the drawing */
export const EndGrips = (props: {
  corners: readonly Point[];
  /** the one his keys are on */
  on:      End | undefined;
}) => {
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  const [ from, to ] = [ props.corners.at(0), props.corners.at(-1) ];
  if (!from || !to) return null;
  const gripListJSX = apart(from, to, GRIP_PX / zoom).map(({ at, end }) => {
    return (
      <span
        key = { end }
        aria-hidden
        className = 'pointer-events-auto absolute -mt-3 -ml-3 grid size-6 cursor-grab place-items-center rounded-full outline-ring after:size-3 after:rounded-full after:border-2 after:border-primary after:bg-background hover:after:bg-primary data-on:outline-2 data-on:after:bg-primary pointer-coarse:not-data-on:hidden'
        data-end = { end }
        data-on = { end === props.on ? '' : undefined }
        style = {{
          transform: `translate(${ at.x }px, ${ at.y }px) scale(${ 1 / zoom })`,
          zIndex:    OVER_PARTS,
        }}
      />
    );
  });

  return <ViewportPortal>{ gripListJSX }</ViewportPortal>;
};

/** an end that goes nowhere yet is there to be taken with its arrow not picked: over the arrows and under every part, so a press on a part stays that part's */
export const LooseTips = (props: {
  /** those with no number yet are in no hand */
  coming: readonly string[] | undefined;
  drawn:  Drawn;
  /** it has its grips */
  picked: string | undefined;
}) => {
  const { parts, routes, seen, sheetOf } = props.drawn;
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  const loose = useMemo(
    () =>
      [ ...routes ].flatMap(([ id, { corners }]) => {
        const [ arrow, from, to ] = [
          parts.get(id),
          corners.at(0),
          corners.at(-1),
        ];
        if (!arrow || !isArrow(arrow) || !from || !to || seen.bundles.has(id))
          return [];
        const ends = END_NAMES.filter((end) => isLoose(arrow[ end ]));

        return ends.length > 0 ? [{ ends, from, id, to }] : [];
      }),
    [ parts, routes, seen ],
  );
  const tipListJSX = loose
    .filter(({ id }) => id !== props.picked && !props.coming?.includes(id))
    .flatMap(({ ends, from, id, to }) => {
      return apart(from, to, GRIP_PX / zoom)
        .filter(({ end }) => ends.includes(end))
        .map(({ at, end }) => {
          return (
            <span
              key = { `${ id } ${ end }` }
              aria-hidden
              className = 'pointer-events-auto absolute -mt-3 -ml-3 grid size-6 cursor-grab place-items-center rounded-full after:size-3 after:rounded-full after:border-2 after:border-primary after:bg-background not-hover:after:hidden pointer-coarse:hidden'
              data-tip = { id }
              data-tip-end = { end }
              style = {{
                transform: `translate(${ at.x }px, ${ at.y }px) scale(${ 1 / zoom })`,
                zIndex:    sheetOf(id) * SHEET + UNDER_PARTS,
              }}
            />
          );
        });
    });

  return <ViewportPortal>{ tipListJSX }</ViewportPortal>;
};

/** the very point an end goes to, and with ⇧ the five it can stick to */
export const EndPoints = (props: { points: HeldEnd[ 'points' ] }) => {
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  const { all, at } = props.points;
  const isAt = (one: Point) => one.x === at?.x && one.y === at.y;
  const pointListJSX = [
    ...all.filter((one) => !isAt(one)),
    ...(at ? [ at ] : []),
  ].map((one) => {
    return (
      <EndPoint
        key = { `${ one.x } ${ one.y }` }
        at = { one }
        isTaken = { isAt(one) }
        zoom = { zoom }
      />
    );
  });

  return <ViewportPortal>{ pointListJSX }</ViewportPortal>;
};
export const EndPoint = (props: {
  at:      Point;
  isTaken: boolean;
  zoom:    number;
}) => {
  const { x, y } = props.at;

  return (
    <span
      aria-hidden
      data-end-point = { props.isTaken ? 'taken' : 'free' }
      className = { cn(
        'pointer-events-none absolute -mt-1.5 -ml-1.5 size-3 rounded-full border-2 border-primary',
        props.isTaken ? 'bg-primary' : 'bg-background',
      ) }
      style = {{
        transform: `translate(${ x }px, ${ y }px) scale(${ 1 / props.zoom })`,
        zIndex:    OVER_PARTS,
      }}
    />
  );
};

/** the room the two take, in canvas px */
export const gripsAt = (corners: readonly Point[], zoom: number): Rect[] => {
  const [ from, to ] = [ corners.at(0), corners.at(-1) ];
  const side = GRIP_PX / zoom;

  return from && to
    ? apart(from, to, side).map(({ at }) => ({
        h: side,
        w: side,
        x: at.x - side / 2,
        y: at.y - side / 2,
      }))
    : [];
};

/** on a short arrow the two stand further apart than its ends, so each can be pressed */
const apart = (
  from: Point,
  to: Point,
  least: number,
): readonly { at: Point; end: End }[] => {
  const [ x, y ] = [ to.x - from.x, to.y - from.y ];
  const far = Math.hypot(x, y);
  const off = Math.max(0, least - far) / 2;
  const [ along, down ] = far === 0 ? [ 1, 0 ] : [ x / far, y / far ];

  return [
    { at: { x: from.x - along * off, y: from.y - down * off }, end: 'from' },
    { at: { x: to.x + along * off, y: to.y + down * off }, end: 'to' },
  ];
};

/** the side of one, in window px */
const GRIP_PX = 24;
const OVER_PARTS = onTop(3500);
/** between the arrows and the parts of a sheet, as `use-flow.ts` has them */
const UNDER_PARTS = 1500;
const END_NAMES = [ 'from', 'to' ] as const satisfies readonly End[];
