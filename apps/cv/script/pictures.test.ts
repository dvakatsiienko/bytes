import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const PUBLIC = join(import.meta.dirname, '../public');

test('a public picture or pdf carries no hidden notes: a name, an id or a date of whoever made it', () => {
  const pictures = readdirSync(PUBLIC, {
    encoding:  'utf8',
    recursive: true,
  }).filter((file) => /\.(?:jpe?g|png|webp|pdf)$/.test(file));
  const noted = pictures.filter((file) => {
    const bytes = readFileSync(join(PUBLIC, file), 'latin1');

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
