/** Monitor makes one event of what lands within 200 ms, and a whole part is one event */
export const sayInParts = async (parts: readonly string[]) => {
  for (const [ index, part ] of parts.entries()) {
    if (index > 0)
      await new Promise((resolve) => {
        setTimeout(resolve, PART_MS);
      });
    await say(part);
  }
};

/** resolves once the words are out of this process; a closed pipe fails here, and nothing is marked */
const say = (text: string) => {
  return new Promise<void>((resolve, reject) => {
    process.stdout.write(`${ text }\n`, (error) =>
      error ? reject(error) : resolve(),
    );
  });
};

const PART_MS = 400;
