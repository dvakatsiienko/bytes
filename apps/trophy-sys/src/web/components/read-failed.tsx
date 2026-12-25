import { CommandButton } from './command-button.tsx';

/** A panel whose data never came: what is missing, why, and the way to ask again. */
export const ReadFailed = (props: ReadFailedProps) => {
  return (
    <section className = 'panel grid place-content-center justify-items-center gap-3 px-4 text-center text-dim'>
      <p>could not read { props.what }</p>
      { props.reason ? (
        <p className = 'text-[12px] wrap-anywhere select-text'>{ props.reason }</p>
      ) : null }
      <CommandButton onClick = { props.onRetry }>try again</CommandButton>
    </section>
  );
};

interface ReadFailedProps {
  onRetry: () => void;
  reason?: string;
  what:    string;
}
