/** a canvas on the page: the drawing itself, and what is read of it. It knows no design and no ask */
export { makeCanvas, useCanvas, useCanvases } from './client.ts';
export { Drawing } from './drawing';
export { usePartsKept } from './part-drafts.ts';
export type { DrawingDoor, Pointed } from './drawing-props.ts';
