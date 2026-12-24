'use client';

import type { Light, Look } from './use-try';
import { lights, looks, pickTry, useTry } from './use-try';

/** the switch of the tries, on a preview only: a small plate in the corner */
export const TrySwitch = () => {
  const { light, look } = useTry();

  return (
    <details className = 'part-tries'>
      <summary>Record: { lookNames[ look ] }</summary>
      <div>
        <fieldset>
          <legend>Record</legend>
          { looks.map((one) => {
            return (
              <button
                key = { one }
                aria-pressed = { look === one }
                type = 'button'
                onClick = { () => pickTry(one, light) }>
                { lookNames[ one ] }
                <small>{ costs[ one ] }</small>
              </button>
            );
          }) }
        </fieldset>
        <fieldset>
          <legend>Its light</legend>
          { lights.map((one) => {
            return (
              <button
                key = { one }
                aria-pressed = { light === one }
                type = 'button'
                onClick = { () => pickTry(look, one) }>
                { lightNames[ one ] }
              </button>
            );
          }) }
        </fieldset>
      </div>
    </details>
  );
};

const lookNames: Record<Look, string> = {
  set:   'Recorded',
  solid: 'True 3D',
  still: 'Still',
};
/** measured on a production build, lighthouse at phone speed */
const costs: Record<Look, string> = {
  set:   'Speed 97 of 100, 160 KB more',
  solid: 'Speed 100 of 100, 134 KB more',
  still: 'Speed 100 of 100, nothing more',
};
const lightNames: Record<Light, string> = {
  follow: 'Follows the pointer',
  sweep:  'Sweeps when the app changes',
};
