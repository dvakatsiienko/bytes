import type { KeyboardEvent } from 'react';
import { Button } from '@ui/kit/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from '@ui/kit/components/dialog';
import { XIcon } from 'lucide-react';

import { hintOf, isKeyOf } from '@/keys';

/** one of his pictures over the page, as large as it fits; Esc, its ✕ or a press beside it puts it away */
export const LargePicture = (props: LargePictureProps) => {
  const { onClose, shown } = props;
  // the keys of the page are not for what lies under it
  const handleKey = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (isKeyOf(event, 'back')) onClose();
  };

  return (
    <Dialog open onOpenChange = { (isOpen) => isOpen || onClose() }>
      <DialogContent
        className = 'w-max max-w-[calc(100vw-2rem)] gap-2 bg-card p-3 sm:max-w-[calc(100vw-4rem)]'
        // opened by the mouse, the small one gets no focus: the next Enter goes to his line
        finalFocus = { shown.isByKey }
        showCloseButton = { false }
        onKeyDown = { handleKey }>
        <div className = 'flex items-center justify-between gap-4 pl-1'>
          <DialogTitle className = 'text-sm'>your { shown.called }</DialogTitle>
          <DialogClose
            render = {
              <Button
                aria-label = 'close the picture'
                size = 'icon-sm'
                title = { `close (${ hintOf('back') })` }
                variant = 'ghost'
              />
            }>
            <XIcon aria-hidden />
          </DialogClose>
        </div>
        <img
          alt = { shown.called }
          className = 'max-h-[calc(100dvh-7rem)] max-w-full justify-self-center rounded-lg object-contain'
          src = { shown.src }
        />
      </DialogContent>
    </Dialog>
  );
};

export interface Shown {
  called:  string;
  isByKey: boolean;
  src:     string;
}

interface LargePictureProps {
  onClose: () => void;
  shown:   Shown;
}
