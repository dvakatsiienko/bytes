import { type FormEvent, useState } from 'react';
import { KeyRound } from 'lucide-react';

// a cloud engine with no key: «set key» opens a masked field in the wave's place. the key lives in this field alone,
// goes once to the keychain through the daemon, and is dropped on save or cancel
export const KeyRow = (props: KeyRowProps) => {
  const [ isOpen, setIsOpen ] = useState(false);
  const [ key, setKey ] = useState('');
  const [ isSaving, setIsSaving ] = useState(false);

  const close = () => {
    setKey('');
    setIsOpen(false);
  };
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!key.trim() || isSaving) return;
    setIsSaving(true);
    const refusal = await props.onSave(key);
    setIsSaving(false);
    if (refusal === undefined) close();
  };

  if (!isOpen)
    return (
      <span className = 'flex h-10 min-w-0 flex-1 items-center gap-2 text-sm'>
        <KeyRound
          aria-hidden = 'true'
          className = 'size-3.5 shrink-0 text-muted-foreground'
        />
        <b className = 'shrink-0 font-semibold'>no api key</b>
        <span className = 'min-w-4 flex-1 border-b border-dotted border-muted-foreground/60' />
        <button
          className = 'h-8 shrink-0 cursor-pointer rounded-full border border-muted-foreground/40 bg-card px-3 hover:border-muted-foreground'
          type = 'button'
          onClick = { () => setIsOpen(true) }>
          set key
        </button>
      </span>
    );

  return (
    <form
      className = 'flex h-10 min-w-0 flex-1 items-center gap-2 text-sm'
      onSubmit = { (event) => void handleSubmit(event) }>
      <KeyRound
        aria-hidden = 'true'
        className = 'size-3.5 shrink-0 text-muted-foreground'
      />
      <input
        // the row opens on a press of «set key», so the field takes the typing at once
        // oxlint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        aria-label = { `${ props.name } api key` }
        autoComplete = 'off'
        className = 'h-8 min-w-0 flex-1 rounded-lg border-2 border-primary bg-card px-2.5 outline-none'
        placeholder = { `paste the ${ props.name } api key` }
        spellCheck = { false }
        type = 'password'
        value = { key }
        onChange = { (event) => setKey(event.target.value) }
        onKeyDown = { (event) => {
          if (event.key === 'Escape') close();
        } }
      />
      <button
        className = 'h-8 shrink-0 cursor-pointer rounded-full bg-primary px-3 font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50'
        disabled = { !key.trim() || isSaving }
        type = 'submit'>
        save key
      </button>
      <button
        className = 'h-8 shrink-0 cursor-pointer rounded-full px-3 text-muted-foreground hover:text-foreground'
        type = 'button'
        onClick = { close }>
        cancel
      </button>
    </form>
  );
};

interface KeyRowProps {
  name:   string;
  // why the key was not kept; nothing when it was
  onSave: (key: string) => Promise<string | undefined>;
}
