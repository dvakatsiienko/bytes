import type { BlueprintOutline } from '../../wire/index.ts';
import { Sketch } from '@/blueprint';

/** a drawing small on its card; an empty one leaves the well empty */
export const DrawingPicture = (props: { outline: BlueprintOutline }) => {
  return (
    <div className = 'well h-44 overflow-hidden rounded-2xl p-4'>
      { props.outline.shapes.length > 0 ? (
        <Sketch outline = { props.outline } />
      ) : null }
    </div>
  );
};
