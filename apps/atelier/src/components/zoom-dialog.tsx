import { Dialog, DialogContent, DialogTitle } from '@ui/kit/components/dialog';
import { useAtom } from 'jotai';

import { zoomAtom } from '../state.ts';
import { ZoomBox } from './zoom-box';

/** pixel inspection: the image in the zoom viewer, fitted when it opens */
export const ZoomDialog = () => {
  const [ zoom, setZoom ] = useAtom(zoomAtom);

  return (
    <Dialog
      open = { zoom !== null }
      onOpenChange = { (open) => (open ? undefined : setZoom(null)) }>
      <DialogContent
        data-viewer
        className = 'flex h-[90dvh] w-[94vw] max-w-none flex-col gap-3 p-3 sm:max-w-none'>
        <DialogTitle
          className = 'truncate pr-8 text-sm font-normal'
          title = { zoom?.alt }>
          { zoom?.alt }
        </DialogTitle>
        { zoom ? (
          <ZoomBox
            className = 'min-h-0 flex-1 rounded-lg border border-foreground/15 bg-ground'
            mode = 'viewer'>
            <img
              alt = { zoom.alt }
              className = 'max-w-none select-none'
              draggable = { false }
              src = { zoom.src }
            />
          </ZoomBox>
        ) : null }
      </DialogContent>
    </Dialog>
  );
};
