import { Button } from '@ui/kit/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@ui/kit/components/popover';
import { ToggleGroup, ToggleGroupItem } from '@ui/kit/components/toggle-group';
import { SettingsIcon } from 'lucide-react';

import { chooseTheme, THEMES, useThemeChoice } from '@/theme/index.ts';

/** what is true on every page of vellum, in the head of each: today the theme alone */
export const Settings = () => {
  const choice = useThemeChoice();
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
    <Popover>
      <PopoverTrigger
        render = {
          <Button
            aria-label = 'settings'
            className = 'size-7 shrink-0 rounded-lg p-0'
            title = 'settings'
            variant = 'ghost'
          />
        }>
        <SettingsIcon />
      </PopoverTrigger>
      <PopoverContent
        align = 'end'
        className = 'tile w-auto rounded-2xl p-3'
        sideOffset = { 14 }>
        <PopoverTitle className = 'px-1'>theme</PopoverTitle>
        <ToggleGroup aria-label = 'theme' spacing = { 1 } value = { [ choice ] }>
          { itemListJSX }
        </ToggleGroup>
      </PopoverContent>
    </Popover>
  );
};
