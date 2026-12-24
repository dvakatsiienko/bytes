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
              <label key = { one }>
                <input
                  checked = { look === one }
                  name = 'look'
                  type = 'radio'
                  onChange = { () => pickTry(one, light) }
                />
                <span>
                  { lookNames[ one ] }
                  <small>{ costs[ one ] }</small>
                </span>
              </label>
            );
          }) }
        </fieldset>
        <fieldset>
          <legend>Its light</legend>
          { lights.map((one) => {
            return (
              <label key = { one }>
                <input
                  checked = { light === one }
                  name = 'light'
                  type = 'radio'
                  onChange = { () => pickTry(look, one) }
                />
                <span>{ lightNames[ one ] }</span>
              </label>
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
  set:   '',
  solid: '',
  still: '',
};
const lightNames: Record<Light, string> = {
  follow: 'and follows the pointer',
  sweep:  'moves with the app',
};
