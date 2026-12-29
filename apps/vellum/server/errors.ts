/** what can be wrong with a call or a file, told apart by who has to act */

/** a mistake in what was asked for, as opposed to a broken file */
export class InputError extends Error {}

/** a file of the design reads as nothing right now: half written, or with a slip somebody has to fix */
export class BrokenFileError extends Error {}
