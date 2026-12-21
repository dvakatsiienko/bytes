import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@ui/kit/components/tooltip';

// a small «i», or a setting's dotted word: its line shows on hover and on keyboard focus (never on a focus a mouse
// click moved, as a popover's open does), and Esc hides it. the line floats over the page, so the cards' scroll box
// never cuts it; `isBelow` opens it under the «i», for a row whose line above would run off the window
export const Info = (props: InfoProps) => {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label = { props.label ? `${ props.label }: ${ props.text }` : props.text }
        closeOnClick = { false }
        delay = { 0 }
        type = 'button'
        className = {
          props.label
            ? 'cursor-help border-b border-dotted border-muted-foreground leading-tight text-muted-foreground hover:text-foreground'
            : 'inline-grid size-6 cursor-help place-items-center rounded-full text-xs text-muted-foreground hover:text-foreground'
        }>
        { props.label ?? 'ⓘ' }
      </TooltipTrigger>
      <TooltipContent
        align = 'start'
        className = 'block w-64 max-w-none border border-border bg-card p-2 text-sm whitespace-normal text-foreground shadow-md *:hidden'
        // the kit's popup names no role; a screen reader and the tests find the line by it
        role = 'tooltip'
        side = { props.isBelow ? 'bottom' : 'top' }>
        { props.text }
      </TooltipContent>
    </Tooltip>
  );
};

interface InfoProps {
  isBelow?: boolean;
  // the setting's own word, dotted, in the «i»'s place
  label?:   string;
  text:     string;
}
