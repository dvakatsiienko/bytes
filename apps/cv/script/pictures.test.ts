import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const APP = join(import.meta.dirname, '..');

test('a public picture or pdf carries no hidden notes: a name, an id or a date of whoever made it', () => {
  const pictures = [ 'public', 'src' ]
    .flatMap((folder) => {
      return readdirSync(join(APP, folder), {
        encoding:  'utf8',
        recursive: true,
      }).map((file) => join(folder, file));
    })
    .filter((file) => /\.(?:avif|jpe?g|png|webp|pdf)$/.test(file));
  const noted = pictures.filter((file) => {
    const bytes = readFileSync(join(APP, file), 'latin1');

    return (
      /xmpmeta|rdf:RDF|Exif\0|EXIF|Photoshop 3|[tiz]TXt|tEXt|eXIf/.test(
        bytes,
      ) ||
      // a jpeg's own comment; its pixels never hold this pair
      (/\.jpe?g$/.test(file) && bytes.includes('\xff\xfe'))
    );
  });

  expect(pictures.length).toBeGreaterThan(10);
  expect(noted).toEqual([]);
});
