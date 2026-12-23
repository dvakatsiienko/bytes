import { LinkedWords } from '@/words/linked-words';

/** words that stand apart in a thin outline. Its name is drawn and read aloud, and is no text: whatever he selects there is the words alone */
export const WordCard = (props: { children: string; name: string }) => {
  return (
    <fieldset
      aria-label = { props.name }
      className = 'min-w-0 rounded-xl border border-muted-foreground/30 px-3 pt-1 pb-2.5 text-sm text-foreground/80'>
      <legend
        aria-hidden
        className = '-ml-1 px-1 text-xs text-muted-foreground before:content-[attr(data-name)]'
        data-name = { props.name }
      />
      <p className = 'wrap-anywhere whitespace-pre-line select-text'>
        <LinkedWords>{ props.children }</LinkedWords>
      </p>
    </fieldset>
  );
};
