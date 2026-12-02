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
import { ChevronDown, Heart } from 'lucide-react';

import { Hint } from '@/components/Hint.tsx';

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
    props.options.find(([id]) => id === props.value)?.[1] ??
    (props.value || 'default voice');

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
        className='cursor-pointer data-selected:bg-muted'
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
        {id ? (
          <Hint side='right' text={isFav ? 'unfavourite' : 'favourite'}>
            <button
              aria-label={`${isFav ? 'unfavourite' : 'favourite'} ${name}`}
              aria-pressed={isFav}
              className={`-my-1 -ml-1.5 inline-grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/12 ${isFav ? 'text-primary' : 'text-popover-foreground/55 hover:text-popover-foreground'}`}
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
              type='button'>
              <Heart
                aria-hidden='true'
                className={`size-3 ${isFav ? 'fill-current' : ''}`}
              />
            </button>
          </Hint>
        ) : (
          // the default voice ('') takes no heart: the daemon refuses one on an empty id. dima's call, 2 Dec: greyed for
          // now, he may want Siri hearts later
          <Hint side='right' text='not supported yet'>
            <span
              aria-label={`favourite ${name}: not supported yet`}
              className='-my-1 -ml-1.5 inline-grid size-7 shrink-0 cursor-not-allowed place-items-center text-popover-foreground/30'
              role='img'>
              <Heart aria-hidden='true' className='size-3' />
            </span>
          </Hint>
        )}
        <span className='flex-1 truncate'>{name}</span>
      </CommandItem>
    );
  });

  return (
    <Popover onOpenChange={setIsOpen} open={isOpen}>
      <PopoverTrigger
        aria-label={`${props.label}: ${current}`}
        className={`flex h-8 min-w-0 items-center gap-1.5 rounded-lg text-left text-sm ${props.isBoxed ? 'w-full justify-between border border-border bg-card pr-2 pl-2.5 hover:border-muted-foreground' : 'max-w-[60%] shrink-0 pr-1.5 pl-2 hover:bg-border/40 data-popup-open:bg-border/40'}`}>
        <span className='inline-flex min-w-0 items-center gap-1.5'>
          {isFavourite(props.value) && (
            <Heart
              aria-hidden='true'
              className='size-3 shrink-0 fill-primary text-primary'
            />
          )}
          <span className='truncate' title={current}>
            {current}
          </span>
        </span>
        <ChevronDown
          aria-hidden='true'
          className='size-3.5 shrink-0 text-muted-foreground'
        />
      </PopoverTrigger>
      <PopoverContent
        align='start'
        aria-label={props.label}
        className='float dark w-(--anchor-width) min-w-64 gap-0 p-0'
        initialFocus={search}>
        <Command loop onKeyDown={handleKeyDown}>
          {/* biome-ignore lint/a11y/noLabelWithoutControl: the kit's Switch is the control, its input rendered inside */}
          <label
            className={`flex min-h-[34px] items-center justify-end gap-2 border-white/10 border-b px-3 text-sm text-popover-foreground/70 ${hasFavourites ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
            only ♥ favourites
            <Switch
              checked={isFavouritesOnly && hasFavourites}
              disabled={!hasFavourites}
              onCheckedChange={setIsFavouritesOnly}
              size='sm'
            />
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
  // the big card's voice box; a well's voice button is plain
  isBoxed?: boolean;
  label: string;
  onChange: (voice: string) => void;
  onFavourite: (voice: string, isFavourite: boolean) => void;
  options: [string, string][];
  value: string;
}
