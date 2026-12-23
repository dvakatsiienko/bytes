import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { useViewportStore, ViewportPortal } from '@xyflow/react';
import { cn } from 'cn';
import { CornerDownLeftIcon } from 'lucide-react';

import type { BoardOnCanvas } from '../../wire/index.ts';
import {
  awakePath,
  boardNameOf,
  boardPath,
  ESC_FROM_BOARD,
} from '../../wire/index.ts';
import { sleepBoard, wakeBoard } from '@/canvas/client.ts';
import type { Rect } from '@/geometry';
import {
  giveKeysToBoard,
  handleLinkClick,
  rememberDrawing,
  takeKeysBack,
} from '@/nav';

/**
 * The one design board that runs, the one he woke. All of it is as it was then,
 * its place too: an agent that edits the drawing takes nothing from under his hands.
 */
export const useAwake = (name: string) => {
  const [ awake, setAwake ] = useState<Awake>();
  const [ why, setWhy ] = useState<{ id: string; says: string }>();
  const keyRef = useRef<string>(undefined);
  /** a key that comes after he left, or woke another, is let go at once */
  const wishRef = useRef(0);

  const letGo = () => {
    wishRef.current += 1;
    if (keyRef.current !== undefined) void sleepBoard(name, keyRef.current);
    keyRef.current = undefined;
    setAwake(undefined);
  };
  /** false when the server has no such board to give */
  const wake = async (board: Omit<Awake, 'src'>) => {
    letGo();
    const wish = wishRef.current;
    setWhy(undefined);
    setAwake(board);
    try {
      const { file, key } = await wakeBoard(name, board.id);
      if (wish !== wishRef.current) {
        void sleepBoard(name, key);

        return true;
      }
      keyRef.current = key;
      setAwake({ ...board, src: awakePath(key, file) });

      return true;
    } catch (error) {
      if (wish !== wishRef.current) return true;
      setWhy({
        id:   board.id,
        says: error instanceof Error ? error.message : String(error),
      });

      return false;
    }
  };

  const leave = useEffectEvent(() => letGo());
  useEffect(() => {
    const handleLeave = () => leave();
    window.addEventListener('pagehide', handleLeave);

    return () => {
      window.removeEventListener('pagehide', handleLeave);
      handleLeave();
    };
  }, [ name ]);

  return { awake, letGo, wake, why };
};

/** where the page of a board stands while it runs: over its picture, and never too narrow to fill the window */
export const sheetOf = (rect: Rect, page: { h: number; w: number }): Rect => {
  const w = Math.max(rect.w, LEAST_WIDE);
  const h = (w * page.h) / page.w;

  return { h, w, x: rect.x + (rect.w - w) / 2, y: rect.y + rect.h - h };
};
const LEAST_WIDE = 320;

/** the board itself, over its part; its picture stands there until its own page does */
export const AwakeSheet = (props: AwakeSheetProps) => {
  const { image, sheet, src } = props.awake;
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [ isThere, setIsThere ] = useState(false);
  /** it has his keys; once he is elsewhere on the page it runs on, but takes no focus until he presses it again */
  const [ isUsed, setIsUsed ] = useState(true);
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);

  // this window can't look in, and hears one thing from it
  const hear = useEffectEvent(({ data, source }: MessageEvent) => {
    if (data === ESC_FROM_BOARD && source === frameRef.current?.contentWindow)
      props.onEscape();
  });
  useEffect(() => {
    const listen = (event: MessageEvent) => hear(event);
    window.addEventListener('message', listen);

    return () => window.removeEventListener('message', listen);
  }, []);
  useEffect(() => {
    const { current: frame } = frameRef;
    if (!frame || !isUsed) return;
    giveKeysToBoard({ frame, leave: () => setIsUsed(false) });
    frame.focus({ preventScroll: true });

    // it can say his Esc itself, and his next Enter would tick the comment that is open
    return takeKeysBack;
  }, [ isUsed, src ]);

  return (
    <ViewportPortal>
      <div
        data-awake
        className = 'awake absolute bg-card bg-size-[100%_100%]'
        data-id = { props.awake.id }
        style = {{
          backgroundImage: isThere || !image ? undefined : `url("${ image }")`,
          // an outline is never thinner than a px of the canvas, and that is wide this near
          boxShadow:       `0 0 0 ${ 2 / zoom }px var(--primary)`,
          height:          sheet.h,
          transform:       `translate(${ sheet.x }px, ${ sheet.y }px)`,
          width:           sheet.w,
        }}>
        { src === undefined ? null : (
          <iframe
            ref = { frameRef }
            className = 'block origin-top-left border-0'
            height = { props.awake.h }
            inert = { !isUsed }
            // it keeps the lock wherever the board leads it (ADR-0006)
            sandbox = 'allow-scripts'
            src = { src }
            title = { props.awake.title }
            width = { props.awake.w }
            style = {{
              pointerEvents: props.canPress ? 'auto' : 'none',
              transform:     `scale(${ sheet.w / props.awake.w })`,
            }}
            onLoad = { ({ currentTarget }) => {
              setIsThere(true);
              // the page that was there before took the keys with it
              if (document.activeElement === currentTarget)
                currentTarget.contentWindow?.focus();
            } }
          />
        ) }
        { isUsed || !props.canPress ? null : (
          <button
            aria-label = { `use ${ props.awake.title } again` }
            className = 'absolute inset-0'
            tabIndex = { -1 }
            title = 'press to use it again'
            type = 'button'
            onClick = { () => setIsUsed(true) }
          />
        ) }
      </div>
    </ViewportPortal>
  );
};

/** what he can do with the board he selected, under it and never past the window's edge */
export const BoardBar = (props: BoardBarProps) => {
  const [ x, y, zoom ] = useViewportStore(({ transform }) => transform);
  const { board, isAwake, rect } = props;
  const why = board && 'why' in board ? board.why : props.why;

  return (
    <div
      className = { cn(
        'slab absolute z-10 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-2xl p-1 text-sm [--under:3.75rem]',
        // in a narrow window the card stands below, and this over it
        props.isCovered
          ? 'max-md:[--under:calc(32dvh+11.5rem)]'
          : 'max-md:[--under:8rem]',
      ) }
      style = {{
        // half of what stands in it
        left: `clamp(min(50%, ${ isAwake ? 14 : 5 }rem), ${ x + (rect.x + rect.w / 2) * zoom }px, max(50%, calc(100% - ${ isAwake ? 14 : 5 }rem)))`,
        top:  `clamp(4.5rem, ${ y + (rect.y + rect.h) * zoom + 8 }px, calc(100% - var(--under)))`,
      }}>
      { why !== undefined && !isAwake ? (
        <output className = 'px-2.5 py-1.5 text-muted-foreground'>{ why }</output>
      ) : null }
      { isAwake ? (
        <>
          <span className = 'py-1.5 pl-2.5 text-pretty text-muted-foreground'>
            a design to try, nothing you change is kept
          </span>
          <Button
            className = 'h-9 rounded-xl px-3 max-md:h-11'
            variant = 'ghost'
            onClick = { props.onLetGo }>
            let it go <Kbd>esc</Kbd>
          </Button>
        </>
      ) : board && 'file' in board ? (
        <Button
          className = 'h-9 rounded-xl px-3 max-md:h-11'
          variant = 'ghost'
          onClick = { props.onWake }>
          wake it{ ' ' }
          <Kbd>
            <CornerDownLeftIcon />
          </Kbd>
        </Button>
      ) : null }
      { board && 'file' in board && !isAwake ? (
        <a
          className = 'flex h-9 items-center rounded-xl px-3 whitespace-nowrap text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:h-11'
          href = { boardPath(board.job, boardNameOf(board.file)) }
          title = 'where its elements take comments, and the asks are'
          onClick = { (event) => {
            rememberDrawing({ ...props.from, job: board.job });
            handleLinkClick(event);
          } }>
          open in the loupe
        </a>
      ) : null }
    </div>
  );
};

export interface Awake {
  h:     number;
  id:    string;
  /** its picture, until its own page is there */
  image: string | undefined;
  sheet: Rect;
  /** none until the server gave it a key */
  src?:  string;
  title: string;
  w:     number;
}

interface AwakeSheetProps {
  awake:    Awake;
  /** off while a press means a comment for the board */
  canPress: boolean;
  onEscape: () => void;
}

interface BoardBarProps {
  /** none once an agent took the part of the awake one away */
  board:     BoardOnCanvas | undefined;
  /** this part, for the way back from the loupe */
  from:      { canvas: string; comments: number; part: string };
  isAwake:   boolean;
  /** the card of the picked part stands over the drawing */
  isCovered: boolean;
  onLetGo:   () => void;
  onWake:    () => void;
  rect:      Rect;
  /** why it did not wake */
  why:       string | undefined;
}
