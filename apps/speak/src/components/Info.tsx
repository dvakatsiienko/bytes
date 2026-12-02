// a small «i», or a setting's dotted word: its line shows on hover and on keyboard focus (never on a focus a mouse click moved, as a popover's open does), and Esc hides it. `below` opens it under the «i»,
// for a row near the top of the page where the sticky header would cover it
export const Info = (props: InfoProps) => {
  return (
    <span className='group relative inline-flex'>
      <button
        aria-label={props.label ? `${props.label}: ${props.text}` : props.text}
        className={
          props.label
            ? 'cursor-help border-muted-foreground border-b border-dotted leading-tight text-muted-foreground hover:text-foreground'
            : 'inline-grid size-6 cursor-help place-items-center rounded-full text-xs text-muted-foreground hover:text-foreground'
        }
        onKeyDown={(event) =>
          event.key === 'Escape' && event.currentTarget.blur()
        }
        type='button'>
        {props.label ?? 'ⓘ'}
      </button>
      <span
        className={`absolute left-0 z-40 hidden w-64 whitespace-normal rounded-md border border-border bg-card p-2 text-sm text-foreground shadow-md group-hover:block group-has-[:focus-visible]:block ${props.below ? 'top-full mt-1' : 'bottom-full mb-1'}`}
        role='tooltip'>
        {props.text}
      </span>
    </span>
  );
};

/* Types */
interface InfoProps {
  below?: boolean;
  // the setting's own word, dotted, in the «i»'s place
  label?: string;
  text: string;
}
