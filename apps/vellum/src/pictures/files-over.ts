import { useSyncExternalStore } from 'react';

/**
 * Files dragged over the page. Without this the browser leaves the page for a
 * file that lands beside the line, and every word not saved yet goes with it.
 */
export const guardDrops = (view: Document | Window) => {
  const handleOver = (event: Event) => {
    const { dataTransfer } = event as DragEvent;
    if (!hasFiles(dataTransfer)) return;
    turnFilesOver(true);
    // a line took it
    if (event.defaultPrevented) return;
    event.preventDefault();
    if (dataTransfer) dataTransfer.dropEffect = 'none';
  };
  const handleDrop = (event: Event) => {
    if (hasFiles((event as DragEvent).dataTransfer)) event.preventDefault();
    turnFilesOver(false);
  };
  view.addEventListener('dragover', handleOver);
  view.addEventListener('drop', handleDrop);

  return () => {
    view.removeEventListener('dragover', handleOver);
    view.removeEventListener('drop', handleDrop);
  };
};

/** he holds files over the page right now, so every line shows that it takes them */
export const useFilesOver = () => useSyncExternalStore(subscribe, () => isOver);

export const hasFiles = (carried: DataTransfer | null) =>
  carried?.types.includes('Files') ?? false;

/** what he copied as a picture, and not words that came with a picture of themselves */
export const pastedFiles = (carried: DataTransfer) => {
  const files = [ ...carried.files ];
  const names = files.map(({ name }) => name);
  // a file copied in the Finder brings its name as words
  const isWords = carried
    .getData('text/plain')
    .split(/[\r\n]+/u)
    .some((line) => line.trim() !== '' && !names.includes(line.trim()));

  return isWords ? [] : files;
};

let isOver = false;
let ends: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

/** a drag that leaves the window or is given up says nothing a page can count on: it is over once no word of it comes */
export const turnFilesOver = (next: boolean) => {
  clearTimeout(ends);
  if (next) ends = setTimeout(() => turnFilesOver(false), 600);
  if (isOver === next) return;
  isOver = next;
  // a screen's own page under the pointer would take the file
  document.documentElement.toggleAttribute('data-files-over', next);

  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};
