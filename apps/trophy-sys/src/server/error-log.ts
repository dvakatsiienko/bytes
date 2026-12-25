export const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : String(cause);

/** a failed store write can carry the sign-in it was saving */
export const tokensStrip = (message: string) =>
  message.replace(/[\w.-]{24,}/gu, '…').slice(0, 500);

/**
 * The one way a caught failure reaches the log. Never the error itself: the
 * store's library puts its whole command into the message, tokens and all.
 */
export const errorLog = (what: string, cause: unknown) =>
  console.error(`${ what }:`, tokensStrip(messageOf(cause)));
