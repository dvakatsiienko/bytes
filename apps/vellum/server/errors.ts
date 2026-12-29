/** what can be wrong with a call or a file, told apart by who has to act */

/** a mistake in what was asked for, as opposed to a broken file */
export class InputError extends Error {}

/** there is none by that name, or it went while the call was on its way. A write is refused for good: tried again it could land on another one that has the name by then */
export class GoneError extends Error {}

/** a file of the design reads as nothing right now: half written, or with a slip somebody has to fix */
export class BrokenFileError extends Error {}
