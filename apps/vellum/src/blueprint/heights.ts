/** how high things lie on the drawing: each open level has so much of its own */
export const SHEET = 10_000;
/** what goes with his hand, and what he takes hold of a part by, lies so high on the topmost sheet: under the marks there, as with no level open */
export const onTop = (height: number) => `calc(var(--top-sheet) + ${ height })`;
