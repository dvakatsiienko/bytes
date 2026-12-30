import type { ReactNode, Ref } from 'react';

import type {
  BlueprintPart,
  BlueprintSpot,
  BlueprintView,
  CommentView,
  PictureView,
} from '../../wire/index.ts';
import type { Point } from '@/blueprint/place.ts';
import type { Mode } from '@/keys';

/** what he means with a press of the comment pointer, and where that was on the canvas */
export interface Pointed {
  /** once what it is on is gone, the line stays there */
  at:   Point;
  /** how far from the corner of what it is on he pressed: that may be moved while he writes */
  off:  Point;
  spot: BlueprintSpot;
}

export interface DrawingDoor {
  /** as `v` does */
  select: () => void;
}

export interface DrawingProps {
  /** the parts his last new ones got, by the id of the edit */
  added?:     BlueprintView[ 'added' ] | undefined;
  /** the parts each copy of his made, by its edit */
  copied?:    BlueprintView[ 'copied' ] | undefined;
  /** what he drew and the server has not told of */
  coming?:    readonly string[] | undefined;
  /** which of the drawings that had this name it is */
  drawing:    number;
  /** more about the picked part; none while he points at a spot or writes there */
  card?:      ReactNode;
  /** there is more about the picked part, and it stands over the drawing */
  isCovered?: boolean;
  /** the numbers that were given before */
  given?:     BlueprintView[ 'given' ] | undefined;
  /** the line he writes a new comment in */
  line?:      (Pointed & { node: ReactNode }) | undefined;
  name:       string;
  /** the comment pointer is on: a press means a spot, and picks nothing */
  onPoint?:   ((pointed: Pointed) => void) | undefined;
  onTool?:    ((tool: Mode | undefined) => void) | undefined;
  parts:      Readonly<Record<string, BlueprintPart>>;
  /** where a picture needs it: nothing but the drawing then, and it says when it is all there */
  picture?:   PictureView | undefined;
  /** what the page's own buttons do to it */
  ref?:       Ref<DrawingDoor> | undefined;
  /** the part the path names, which may be gone */
  selected?:  string | undefined;
  /** whether he can take his last edit back, and do one again */
  steps?:     BlueprintView[ 'steps' ] | undefined;
  /** what is said on it; a picture is free of it */
  talk?: {
    comments:    readonly CommentView[];
    /** off, the drawing has the open one's alone */
    hasNumbers:  boolean;
    openComment: number | undefined;
  };
  /** what he draws with; none is the hand that picks */
  tool?:    Mode | undefined;
  /** the parts with an edit of his that is held up */
  unsaved?: ReadonlySet<string> | undefined;
}
