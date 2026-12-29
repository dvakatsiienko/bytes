import { useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@ui/kit/components/popover';
import { ToggleGroup, ToggleGroupItem } from '@ui/kit/components/toggle-group';
import { SettingsIcon } from 'lucide-react';

import { hintOf, useKeys } from '@/keys';
import { chooseTheme, THEMES, useThemeChoice } from '@/theme/index.ts';

/** what is true on every page of vellum, in the head of each: today the theme alone */
export const Settings = () => {
  const choice = useThemeChoice();
  const [ isOpen, setIsOpen ] = useState(false);
  /** what had the focus when its key opened it; none when the gear did */
  const cameFromRef = useRef<Element | null>(null);
  useKeys('settings', {
    does: {
      toggle: () => {
        if (!isOpen) cameFromRef.current = document.activeElement;
        setIsOpen(!isOpen);
      },
    },
    is: { isOpen },
  });
  const handleOpenChange = (willOpen: boolean) => {
    if (willOpen) cameFromRef.current = null;
    setIsOpen(willOpen);
  };
  // on the gear the next Enter would open it again, and not be for what he was at
  const focusAfter = (closedBy: string) => {
    const from = cameFromRef.current;
    if (!from) return true;

    // a press goes where it is; closed by our key it says nothing
    return ![ 'mouse', 'pen', 'touch' ].includes(closedBy) &&
      from instanceof HTMLElement &&
      from !== document.body
      ? from
      : false;
  };
  const itemListJSX = THEMES.map((name) => {
    return (
      <ToggleGroupItem
        key = { name }
        className = 'h-9 rounded-xl px-3 aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:h-11'
        value = { name }
        onClick = { () => chooseTheme(name) }>
        { name }
      </ToggleGroupItem>
    );
  });

  return (
    <Popover open = { isOpen } onOpenChange = { handleOpenChange }>
      <PopoverTrigger
        render = {
          <Button
            aria-label = 'settings'
            className = 'size-7 shrink-0 rounded-lg p-0'
            title = { `settings (${ hintOf('settings') })` }
            variant = 'ghost'
          />
        }>
        <SettingsIcon />
      </PopoverTrigger>
      <PopoverContent
        align = 'end'
        className = 'tile w-auto rounded-2xl p-3'
        finalFocus = { focusAfter }
        sideOffset = { 14 }>
        <PopoverTitle className = 'px-1'>theme</PopoverTitle>
        <ToggleGroup aria-label = 'theme' spacing = { 1 } value = { [ choice ] }>
          { itemListJSX }
        </ToggleGroup>
      </PopoverContent>
    </Popover>
  );
};
