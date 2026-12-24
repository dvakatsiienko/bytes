import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const PUBLIC = join(import.meta.dirname, '../public');

test('a public picture carries no hidden notes: a name, an id or a date of whoever made it', () => {
  const pictures = readdirSync(PUBLIC, {
    encoding:  'utf8',
    recursive: true,
  }).filter((file) => /\.(?:jpe?g|png|webp)$/.test(file));
  const noted = pictures.filter((file) => {
    return /xmpmeta|Exif\0|Photoshop 3|tEXt|iTXt|eXIf/.test(
      readFileSync(join(PUBLIC, file), 'latin1'),
    );
  });

  expect(pictures.length).toBeGreaterThan(10);
  expect(noted).toEqual([]);
});
