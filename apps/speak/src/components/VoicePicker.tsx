import { type KeyboardEvent, useRef, useState } from 'react';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@ui/kit/components/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@ui/kit/components/popover';
import { Switch } from '@ui/kit/components/switch';

// a voice list that floats under its button: «only ♥ favourites» at its head, favourites on top, a ♥ per voice and a
// tick on the picked one. each ♥ is a tab stop; ⇧↵ hearts the highlighted voice as a shortcut
export const VoicePicker = (props: VoicePickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isFavouritesOnly, setIsFavouritesOnly] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const isFavourite = (id: string) => props.favourites.includes(id);
  const hasFavourites = props.options.some(([id]) => isFavourite(id));
  const sorted = [
    ...props.options.filter(([id]) => isFavourite(id)),
    ...props.options.filter(([id]) => !isFavourite(id)),
  ];
  const shown =
    isFavouritesOnly && hasFavourites
      ? sorted.filter(([id]) => isFavourite(id))
      : sorted;
  const current =
    props.options.find(([id]) => id === props.value)?.[1] ?? props.value;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || !event.shiftKey) return;
    // ⇧↵ never picks: cmdk's own enter would
    event.preventDefault();
    const id = event.currentTarget
      .querySelector('[cmdk-item][data-selected=true]')
      ?.getAttribute('data-voice');
    // the default voice ('') takes no heart
    if (!id) return;
    props.onFavourite(id, !isFavourite(id));
  };

  const itemListJSX = shown.map(([id, name]) => {
    const isFav = isFavourite(id);
    return (
      <CommandItem
        className='data-selected:bg-muted'
        data-checked={id === props.value}
        data-voice={id}
        key={id || 'default'}
        keywords={[id]}
        onSelect={() => {
          props.onChange(id);
          setIsOpen(false);
        }}
        title={name}
        value={`${name} ${id}`}>
        <span className='flex-1 truncate'>{name}</span>
        {id && (
          <button
            aria-label={`${isFav ? 'unfavourite' : 'favourite'} ${name}`}
            aria-pressed={isFav}
            className={`-my-1 inline-grid size-7 place-items-center rounded hover:bg-accent ${isFav ? 'text-primary' : 'text-muted-foreground'}`}
            onClick={(event) => {
              event.stopPropagation();
              props.onFavourite(id, !isFav);
            }}
            // enter or space on a focused ♥ hearts it: cmdk's own enter would pick the voice
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ')
                event.stopPropagation();
            }}
            // a click keeps the caret in the search, so the arrows still walk the list
            onPointerDown={(event) => event.preventDefault()}
            title={isFav ? 'unfavourite' : 'favourite'}
            type='button'>
            {isFav ? '♥' : '♡'}
          </button>
        )}
      </CommandItem>
    );
  });

  return (
    <Popover onOpenChange={setIsOpen} open={isOpen}>
      <PopoverTrigger
        aria-label={`${props.label}: ${current}`}
        className='flex w-full items-center justify-between rounded-lg border border-border bg-card px-3 py-1.5 text-left text-sm hover:border-muted-foreground'>
        <span className='truncate'>
          {isFavourite(props.value) ? '♥ ' : ''}
          {current}
        </span>
        <span aria-hidden='true' className='text-muted-foreground'>
          ▾
        </span>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        aria-label={props.label}
        className='float dark w-(--anchor-width) min-w-64 gap-0 p-0'
        initialFocus={search}>
        <Command loop onKeyDown={handleKeyDown}>
          {/* biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch is the control, its input rendered inside */}
          <label
            className={`flex min-h-9 items-center gap-2.5 px-3 text-sm ${hasFavourites ? 'cursor-pointer' : 'cursor-not-allowed text-muted-foreground'}`}>
            <Switch
              checked={isFavouritesOnly && hasFavourites}
              disabled={!hasFavourites}
              onCheckedChange={setIsFavouritesOnly}
              size='sm'
            />
            only ♥ favourites
          </label>
          <CommandInput placeholder='find a voice' ref={search} />
          <CommandList className='p-1'>
            <CommandEmpty>no voice by that name</CommandEmpty>
            {itemListJSX}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

/* Types */
interface VoicePickerProps {
  favourites: string[];
  label: string;
  onChange: (voice: string) => void;
  onFavourite: (voice: string, isFavourite: boolean) => void;
  options: [string, string][];
  value: string;
}
