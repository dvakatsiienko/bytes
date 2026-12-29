import type { FormEvent } from 'react';
import { Input } from '@ui/kit/components/input';

import { isKeyOf } from '@/keys';

/** the name of a drawing turned into a line, on its card and in the archive */
export const NameLine = (props: {
  isWrong:  boolean;
  name:     string;
  onClose:  () => void;
  onSubmit: () => void;
  onType:   (typed: string) => void;
  typed:    string;
  whyId:    string;
}) => {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    props.onSubmit();
  };

  return (
    // as high as the name it takes the place of
    <form className = '-mx-2 -my-1.5' onSubmit = { handleSubmit }>
      <Input
        // he pressed the button to write here
        // oxlint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        aria-describedby = { props.whyId }
        aria-invalid = { props.isWrong }
        aria-label = { `new name of ${ props.name }` }
        autoComplete = 'off'
        className = 'h-9'
        enterKeyHint = 'done'
        maxLength = { 60 }
        spellCheck = { false }
        value = { props.typed }
        onChange = { (event) => props.onType(event.target.value) }
        onFocus = { (event) => event.target.select() }
        onKeyDown = { (event) => {
          if (isKeyOf(event, 'back')) props.onClose();
        } }
      />
    </form>
  );
};
