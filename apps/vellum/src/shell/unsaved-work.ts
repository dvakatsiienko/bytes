import { blueprintHome } from '../../wire/index.ts';
import { partDraftsNow } from '@/blueprint';
import { draftsNow, isEmpty } from '@/comments';
import { outboxNow } from '@/outbox';

/** whether this browser has words or edits of a drawing that its server has not: they would stay behind under a name that is gone */
export const hasUnsavedWork = (name: string) => {
  const home = blueprintHome(name);

  return (
    outboxNow().presses.some(({ design }) => design === home) ||
    Object.entries(draftsNow()).some(
      ([ line, draft ]) => line.startsWith(`${ home }/`) && !isEmpty(draft),
    ) ||
    Object.values(partDraftsNow()).some((draft) => draft.home === home)
  );
};
