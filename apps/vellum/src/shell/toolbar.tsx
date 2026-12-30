import type { ComponentType, MouseEvent } from 'react';
import { useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';
import {
  ArrowRightIcon,
  CircleIcon,
  HandIcon,
  MessageSquareOffIcon,
  MessageSquarePlusIcon,
  MessagesSquareIcon,
  MousePointer2Icon,
  ShapesIcon,
  SlashIcon,
  SquareDashedIcon,
  SquareIcon,
  TypeIcon,
} from 'lucide-react';

import type { Mode, Tool } from '@/keys';
import { hintOf, TOOLS } from '@/keys';
import { dropFocus } from '@/nav';
import { TURNED_ON } from '@/shell/comment-pointer';

/** what he picks, moves the view and draws with, a letter under each; in a narrow window one button opens it, and a finger draws nothing */
export const Toolbar = (props: ToolbarProps) => {
  return (
    <div
      aria-label = 'tools'
      className = 'slab absolute bottom-3 left-[max(17.75rem,calc(50%-12.625rem))] z-10 hidden items-center rounded-2xl p-1 @2xl:flex'
      role = 'toolbar'>
      <Tools { ...props } className = 'pointer-coarse:hidden' />
      <ToolButton
        disabled = { !props.pointer.canPoint }
        icon = { MessageSquarePlusIcon }
        isOn = { props.pointer.isPointing }
        name = 'comment'
        onPress = { props.pointer.toggle }
      />
      <ToolButton
        disabled = { !props.all.canTurn }
        icon = { props.all.isOn ? MessagesSquareIcon : MessageSquareOffIcon }
        isOn = { props.all.isOn }
        label = { props.all.says }
        name = 'allComments'
        onPress = { props.all.toggle }
      />
    </div>
  );
};

/** the same where there is no room for them beside the zoom */
export const FoldedToolbar = (props: ToolbarProps) => {
  const [ isOpen, setIsOpen ] = useState(false);

  return (
    <div className = '@2xl:hidden pointer-coarse:hidden'>
      { isOpen ? (
        <div
          aria-label = 'tools'
          className = 'slab arrive absolute right-1 bottom-full flex items-center rounded-2xl p-1'
          role = 'toolbar'>
          <Tools { ...props } />
        </div>
      ) : null }
      <Button
        aria-expanded = { isOpen }
        aria-pressed = { props.tool !== undefined && props.tool !== 'hand' }
        className = 'key h-9 rounded-xl px-3'
        variant = 'ghost'
        onClick = { (event) => {
          setIsOpen((is) => !is);
          dropFocus(event);
        } }>
        <ShapesIcon aria-hidden /> draw
      </Button>
    </div>
  );
};

const Tools = (props: ToolbarProps & { className?: string }) => {
  const { className, onTool, pointer, tool } = props;
  const toolListJSX = TOOLS.map((name) => {
    return (
      <ToolButton
        key = { name }
        className = { className }
        icon = { ICONS[ name ] }
        isOn = { tool === name }
        name = { name }
        onPress = { () => onTool(name) }
      />
    );
  });

  return (
    <>
      <ToolButton
        className = { className }
        icon = { MousePointer2Icon }
        isOn = { tool === undefined && !pointer.isPointing }
        name = 'select'
        onPress = { () => onTool(undefined) }
      />
      <ToolButton
        className = { className }
        icon = { HandIcon }
        isOn = { tool === 'hand' }
        name = 'hand'
        onPress = { () => onTool('hand') }
      />
      { toolListJSX }
    </>
  );
};
const ICONS = {
  arrow:   ArrowRightIcon,
  box:     SquareIcon,
  circle:  CircleIcon,
  line:    SlashIcon,
  section: SquareDashedIcon,
  text:    TypeIcon,
} as const satisfies Record<Tool, ComponentType>;

const ToolButton = (props: ToolButtonProps) => {
  const { icon: Icon, isOn, name } = props;
  const label = props.label ?? name;
  // one whose words turn round with it is no pressed one to a screen reader
  const isTold = props.label === undefined;
  const key = hintOf(name);

  return (
    <Button
      aria-label = { label }
      aria-pressed = { isTold ? isOn : undefined }
      data-on = { isOn && !isTold ? '' : undefined }
      disabled = { props.disabled }
      title = { `${ label } (${ key })` }
      variant = 'ghost'
      className = { cn(
        'h-12 w-8 flex-col gap-0.5 rounded-xl px-0 @3xl:w-11 aria-pressed:bg-primary aria-pressed:text-primary-foreground',
        TURNED_ON,
        props.className,
      ) }
      onClick = { (event) => {
        props.onPress();
        toDrawing(event);
      } }>
      <Icon aria-hidden />
      <span aria-hidden className = 'text-xs/4 uppercase'>
        { key }
      </span>
    </Button>
  );
};
/** the next key is for the drawing: Enter draws there, and does not press the button once more */
const toDrawing = (event: MouseEvent<HTMLElement>) => {
  dropFocus(event);
  if (event.detail === 0)
    document
      .querySelector<HTMLElement>('[data-drawing]')
      ?.focus({ preventScroll: true });
};

interface ToolbarProps {
  all: {
    canTurn: boolean;
    isOn:    boolean;
    says:    string;
    toggle:  () => void;
  };
  onTool:  (tool: Mode | undefined) => void;
  pointer: { canPoint: boolean; isPointing: boolean; toggle: () => void };
  tool:    Mode | undefined;
}

interface ToolButtonProps {
  className?: string | undefined;
  disabled?:  boolean;
  icon:       ComponentType;
  isOn:       boolean;
  /** what a press does, where that is not its name; they say too whether it is on */
  label?:     string;
  /** its words, and its row in the table of keys */
  name:       Mode | 'allComments' | 'comment' | 'select';
  onPress:    () => void;
}
