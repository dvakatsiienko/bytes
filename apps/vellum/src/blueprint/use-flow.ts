import { useMemo } from 'react';
import { Position } from '@xyflow/react';

import { layersIn } from '../../layout/index.ts';
import type {
  BlueprintPart,
  CommentView,
  ScreenOnBlueprint,
  Theme,
} from '../../wire/index.ts';
import {
  blueprintHome,
  commentPath,
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  kindOf,
} from '../../wire/index.ts';
import { isCarried } from '@/blueprint/hand.ts';
import type { Held, Moved } from '@/blueprint/hand.ts';
import { SHEET } from '@/blueprint/heights.ts';
import type { ArrowEdge, PartNode } from '@/blueprint/parts';
import { closedOver } from '@/blueprint/place.ts';
import type { Parts } from '@/blueprint/place.ts';
import { pictureUrl } from '@/blueprint/screens.ts';
import type { Drawn } from '@/blueprint/view.ts';
import { dayOf } from '@/clock';

/** the drawing as the library takes it: a node a part, an edge an arrow, and what he holds under his hand */
export const useFlow = (given: Given) => {
  const {
    awake,
    screens,
    comments,
    copy,
    cut,
    drawn: { grounds, parts, rects, routes, seen, sheetOf, sheets },
    file,
    hasLevels,
    held,
    lit,
    moved,
    name,
    open,
    theme,
    unsaved,
    written,
  } = given;
  /** what he will see in each once it is open */
  const holds = useMemo(() => {
    const held = Map.groupBy(file.values(), (part) =>
      isPlaced(part) ? part.in : undefined,
    );

    return new Map(
      [ ...file ].flatMap(([ id, part ]) =>
        isLevel(part) ? [ [ id, held.get(id)?.length ?? 0 ] as const ] : [],
      ),
    );
  }, [ file ]);
  /** the open comments that are away in each closed level: how many, and the first of them */
  const said = useMemo(() => {
    const counts = new Map<string, Said>();

    for (const { number, place, spot, state } of comments ?? []) {
      const level =
        state === 'open' && place.is === 'here' && spot
          ? closedOver(file, seen, open, spot)
          : undefined;
      if (level === undefined) continue;
      const { count = 0, first = number } = counts.get(level) ?? {};
      counts.set(level, { count: count + 1, first });
    }

    return counts;
  }, [ file, open, seen, comments ]);
  const layers = useMemo(
    () =>
      new Map(
        sheets.flatMap((sheet) => [
          ...layersIn(parts, sheet.rects, sheet.grounds),
        ]),
      ),
    [ parts, sheets ],
  );
  const nodes = useMemo(
    () => [
      SPOT,
      ...[ ...rects ].flatMap(([ id, rect ]): PartNode[] => {
        const part = parts.get(id);
        if (!isPlaced(part)) return [];
        const kind = kindOf(id);
        const isSelected = lit.has(id);
        const isAwake = id === awake;
        const isHidden = isAwake || id === written;
        const isUnsaved = unsaved?.has(id) === true;
        const image =
          kind === 'screen'
            ? pictureUrl(name, id, screens?.[ id ], theme)
            : undefined;
        const screen = screens?.[ id ];
        const gone =
          screen && 'why' in screen && screen.since !== undefined
            ? dayOf(screen.since)
            : undefined;
        const isTop = hasLevels && part.in === undefined;
        const level = isLevel(part)
          ? {
              isOpen:  open.has(id),
              isUnder: sheetOf(id) < sheets.length - 1,
              said:    sayingOf(name, said.get(id)),
              says:    saysHeld(holds.get(id) ?? 0),
            }
          : undefined;
        const zIndex =
          sheetOf(id) * SHEET +
          (layers.get(id) ?? (isSelected ? OVER_ALL : OVER_ARROWS));
        const isGround = grounds.has(id);
        const isCut = cut.size > 0 && isCarried(file, id, cut);

        return [
          sameNode(
            part,
            [
              id,
              rect,
              isSelected,
              zIndex,
              image,
              isHidden,
              isCut,
              gone,
              isGround,
              isTop,
              isUnsaved,
              level,
            ],
            () => ({
              data: {
                gone,
                image,
                isGround,
                isSelected,
                isTop,
                isUnsaved,
                level,
                part,
              },
              handles:  HANDLES,
              height:   rect.h,
              id,
              position: { x: rect.x, y: rect.y },
              // the screen itself stands in its place, or the line with its words
              style:    isHidden
                ? { visibility: 'hidden' }
                : isCut
                  ? { opacity: 0.4 }
                  : {},
              type:  kind,
              width: rect.w,
              zIndex,
            }),
          ),
        ];
      }),
    ],
    [
      awake,
      screens,
      cut,
      file,
      grounds,
      hasLevels,
      holds,
      layers,
      lit,
      name,
      open,
      parts,
      rects,
      said,
      sheetOf,
      sheets.length,
      theme,
      unsaved,
      written,
    ],
  );
  const edges = useMemo(() => {
    // one with an end that is not there is named beside the drawing
    return [ ...routes ].flatMap(([ id, route ]): ArrowEdge[] => {
      const arrow = parts.get(id);
      if (!arrow || !isArrow(arrow)) return [];
      const isSelected = lit.has(id);
      const isLit = isSelected || lit.has(arrow.from) || lit.has(arrow.to);
      const over = sheetOf(id) * SHEET;

      return [
        sameEdge(arrow, [ id, route, isLit, isSelected, over ], () => ({
          data: {
            arrow,
            isLit,
            isSelected,
            route,
            z: over + (isLit ? OVER_ALL + 1 : OVER_ARROWS + 1),
          },
          id,
          source: isLoose(arrow.from) ? SPOT.id : arrow.from,
          target: isLoose(arrow.to) ? SPOT.id : arrow.to,
          type:   'arrow',
          zIndex: over + (isLit ? ARROWS + 1 : ARROWS),
        })),
      ];
    });
  }, [ lit, parts, routes, sheetOf ]);
  // what he holds is drawn anew at every move, and the thousands beside it are not looked at
  const nodesNow = useMemo(
    () =>
      moved
        ? nodes.map((node): PartNode => {
            const rect = moved.rects.get(node.id);

            return rect
              ? {
                  ...node,
                  position: { x: rect.x, y: rect.y },
                  ...(held?.resize && {
                    data: {
                      ...node.data,
                      part: { ...node.data.part, size: [ rect.w, rect.h ] },
                    },
                    height: rect.h,
                    width:  rect.w,
                  }),
                  // over all it is carried past; one he resizes stays under what stands in it
                  zIndex: (node.zIndex ?? 0) + (held?.resize ? 0 : OVER_ALL),
                }
              : node;
          })
        : nodes,
    [ held?.resize, moved, nodes ],
  );
  const edgesNow = useMemo(
    () =>
      moved
        ? edges.map((edge): ArrowEdge => {
            const route = moved.routes.get(edge.id);

            return route && edge.data
              ? { ...edge, data: { ...edge.data, route } }
              : edge;
          })
        : edges,
    [ edges, moved ],
  );

  if (!copy) return { edges: edgesNow, nodes: nodesNow };

  return {
    edges: [
      ...edges,
      ...edges.flatMap((edge): ArrowEdge[] => {
        const route = copy.routes.get(edge.id);

        return route && edge.data
          ? [
              {
                ...edge,
                data:   { ...edge.data, route },
                id:     copyOf(edge.id),
                source: copyOf(edge.source),
                target: copyOf(edge.target),
              },
            ]
          : [];
      }),
    ],
    nodes: [
      ...nodes,
      ...nodes.flatMap((node): PartNode[] => {
        const rect = copy.rects.get(node.id);

        return rect
          ? [
              {
                ...node,
                id:       copyOf(node.id),
                position: { x: rect.x, y: rect.y },
                zIndex:   (node.zIndex ?? 0) + OVER_ALL,
              },
            ]
          : [];
      }),
    ],
  };
};

/** no part has such an id, and it still tells the kind */
const copyOf = (id: string) => (id === SPOT.id ? id : `${ id }-copy`);

/**
 * What was made of a part last time, while all it was made from is the same: an
 * edit of one part among thousands then draws that one anew and no other. A read
 * of the blueprint keeps the object of every part that did not change.
 */
const keepSame = <Made>() => {
  const made = new WeakMap<BlueprintPart, { from: string; made: Made }>();

  return (part: BlueprintPart, from: readonly unknown[], make: () => Made) => {
    const now = JSON.stringify(from);
    const last = made.get(part);
    if (last?.from === now) return last.made;
    const next = make();
    made.set(part, { from: now, made: next });

    return next;
  };
};
const sameNode = keepSame<PartNode>();
const sameEdge = keepSame<ArrowEdge>();

/** how much a closed level holds, on its tile */
const saysHeld = (parts: number) =>
  parts === 0 ? 'empty' : `${ parts } ${ parts === 1 ? 'part' : 'parts' }`;
/** the comments in it, and the way to the first */
const sayingOf = (blueprint: string, said: Said | undefined) =>
  said && {
    path: commentPath(blueprintHome(blueprint), said.first),
    says: `${ said.count } ${ said.count === 1 ? 'comment' : 'comments' }`,
  };

/** sections and what others stand on lie lowest, each over the one around it; then the arrows, then the parts */
const ARROWS = 1000;
const OVER_ARROWS = 2000;
const OVER_ALL = 3000;

/** told beforehand: a part made anew at each step of a drag has none until it is measured, and the library draws no arrow to it */
const HANDLES = [
  { position: Position.Top, type: 'source' as const, x: 0, y: 0 },
];
/** the library draws no arrow to a node it doesn't know: for each end that goes nowhere yet it gets this one, and the way is ours */
const SPOT: PartNode = {
  data: {
    isGround:   false,
    isSelected: false,
    isTop:      false,
    isUnsaved:  false,
    part:       { at: [ 0, 0 ], size: [ 1, 1 ], text: '' },
  },
  handles:  HANDLES,
  height:   1,
  hidden:   true,
  id:       'spot',
  position: { x: 0, y: 0 },
  type:     'text',
  width:    1,
};

interface Said {
  count: number;
  first: number;
}

interface Given {
  /** the screen that runs over its own part */
  awake:     string | undefined;
  screens:   Readonly<Record<string, ScreenOnBlueprint>> | undefined;
  comments:  readonly CommentView[] | undefined;
  /** the copies that go with his mouse */
  copy:      Moved | undefined;
  /** what he cut stands dimmed */
  cut:       ReadonlySet<string>;
  drawn:     Drawn;
  file:      Parts;
  hasLevels: boolean;
  held:      Held | undefined;
  /** what is shown as picked */
  lit:       ReadonlySet<string>;
  moved:     Moved | undefined;
  name:      string;
  open:      ReadonlySet<string>;
  theme:     Theme;
  unsaved:   ReadonlySet<string> | undefined;
  /** the part whose words he types */
  written:   string | undefined;
}
