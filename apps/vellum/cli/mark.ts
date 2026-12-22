import { post } from './client.ts';

/** `<ask-id> seen`, or `<ask-id> applied <version>` */
export const mark = async (jobDir: string, args: string[]) => {
  const [ id, as, version ] = args;
  if (!id || (as !== 'seen' && as !== 'applied'))
    throw new Error('mark <job> <ask-id> seen | applied <version>');
  if (as === 'applied' && !version)
    throw new Error('applied needs the board version, e.g. v1.20');
  await post(jobDir, 'mark', { as, id, version });
  console.log(`vellum: ${ id } ${ as }${ version ? ` in ${ version }` : '' }`);
};
