/** wheel events that follow one another with no pause: his fingers, and the scroll that coasts on after them */
export const wheelRun = (run: WheelRun | undefined, at: number): WheelRun => ({
  began: run && at - run.last < PAUSE_MS ? run.began : at,
  last:  at,
});

/** a coast leaves out two frames at most: 39 ms was the longest gap in eleven recorded swipes, and a hand that scrolls anew takes longer than this */
const PAUSE_MS = 100;

export interface WheelRun {
  began: number;
  last:  number;
}
