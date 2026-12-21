import { expect, it } from 'vitest';

import { langsOf } from './src/draft.ts';

it.each([
  [ 'nothing edited', undefined, []],
  [ 'the uk chain', { chain: { uk: [ 'kokoro' ] } }, [ 'uk' ]],
  [ 'a ru voice', { engines: { fish: { voice: { ru: 'x' } } } }, [ 'ru' ]],
  [ 'a shared speed', { engines: { fish: { speed: 1.2 } } }, [ 'en', 'uk', 'ru' ]],
  [ 'the first audio budget', { firstAudioMs: 800 }, [ 'en', 'uk', 'ru' ]],
])('an edit of %s marks its tabs', (_, changes, langs) => {
  expect(langsOf(changes)).toEqual(langs);
});
