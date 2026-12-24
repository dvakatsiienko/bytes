'use client';

import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';

import light0 from './set/light-0.avif';
import light1 from './set/light-1.avif';
import light2 from './set/light-2.avif';
import light3 from './set/light-3.avif';
import light4 from './set/light-4.avif';
import light5 from './set/light-5.avif';
import light6 from './set/light-6.avif';
import light7 from './set/light-7.avif';
import { isFrugal, whenIdle } from './when-idle';

/** the 3d record as pictures, over the still one once all of them are here. css fades between them as the light goes */
export const RecordedSet = () => {
  const [ isHere, setIsHere ] = useState(false);

  useEffect(() => {
    if (isFrugal()) return;
    let isGone = false;
    const load = async () => {
      await Promise.all(
        lights.map(({ src }) => {
          const picture = new Image();
          picture.src = src;

          return picture.decode();
        }),
      );
      if (!isGone) setIsHere(true);
    };
    const cancel = whenIdle(() => void load().catch(() => {}));

    return () => {
      isGone = true;
      cancel();
    };
  }, []);

  if (!isHere) return null;

  const pictureListJSX = lights.map(({ src }, at) => {
    return (
      // oxlint-disable-next-line nextjs/no-img-element
      <img
        key = { src }
        alt = ''
        height = { 420 }
        src = { src }
        style = {{ '--place': at - BEFORE } as CSSProperties}
        width = { 780 }
      />
    );
  });

  return <div className = 'part-record-set'>{ pictureListJSX }</div>;
};

/** two places before the first app and two after the last: as far as the pointer and the sweep take the light */
const BEFORE = 2;
const lights = [ light0, light1, light2, light3, light4, light5, light6, light7 ];
