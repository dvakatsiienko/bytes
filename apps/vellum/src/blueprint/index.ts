/** a blueprint on the page: the drawing itself, and what is read of it. It knows no design and no ask */
export {
  deleteBlueprint,
  giveBackDeleted,
  renameDeleted,
  makeBlueprint,
  renameBlueprint,
  useBlueprint,
  useBlueprints,
  useDeletedBlueprints,
} from './client.ts';
export { Drawing } from './drawing';
export {
  dropPartDraft,
  partDraftsNow,
  restorePartDraft,
  usePartDrafts,
  usePartsKept,
} from './part-drafts.ts';
export { Sketch } from './sketch';
export type { DrawingDoor, Pointed } from './drawing-props.ts';
