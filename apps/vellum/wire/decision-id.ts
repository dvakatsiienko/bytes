/**
 * A decision is found by its number: `ask-28` and `decision-28` are one, whichever stands in the designer's file, on the pin or in a line of
 * the log. An id is never rewritten, so what holds one keeps the form it was born in.
 */
export const DECISION_ID = /^(?:ask|decision)-(?<number>\d+)$/u;

export const decisionNumberOf = (id: string) => {
  const { number } = DECISION_ID.exec(id)?.groups ?? {};

  return number === undefined ? undefined : Number(number);
};

/** what he and an agent read, whichever form it was born in; what stands behind its number, as `@2`, stays */
export const decisionNameOf = (id: string) =>
  id.replace(/^ask-(?=\d+(?:@|$))/u, 'decision-');

/** what a map or a set holds it under: the same for both forms, and what the stores hold already */
export const decisionKeyOf = (id: string) => {
  const number = decisionNumberOf(id);

  return number === undefined ? id : `ask-${ number }`;
};

export const isSameDecision = (one: string, other: string) => {
  const number = decisionNumberOf(one);

  return (
    one === other ||
    (number !== undefined && number === decisionNumberOf(other))
  );
};

/** of the ids on a screen the one that is this decision's pin: with both forms there, its own */
export const pinFor = (ids: readonly string[], id: string) =>
  ids.find((one) => one === id) ?? ids.find((one) => isSameDecision(one, id));

/** what an agent types means this one: its id in either form, or the number alone */
export const isDecisionSaid = (id: string, said: string) =>
  isSameDecision(id, /^\d+$/u.test(said) ? `ask-${ said }` : said);
