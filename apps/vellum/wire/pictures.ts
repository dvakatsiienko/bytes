import { z } from 'zod';

/** the pictures dima adds to his words on a comment; the browser and the server read a picture's kind by this one rule */

const KINDS = [ 'avif', 'gif', 'jpeg', 'png', 'webp' ] as const;
/** more than this is refused, by the page and by the server */
export const MOST_BYTES = 20 * 1024 * 1024;

/** why words are refused whose picture is neither in the browser nor on the server */
export const PICTURE_GONE = 'a picture in it is gone from this browser';

/** what a picture is called everywhere: an id of its own, and the kind its file said it is; what it is, its bytes say */
export const pictureName = z
  .string()
  .regex(
    new RegExp(
      `^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.(?:${ KINDS.join('|') })$`,
      'u',
    ),
  );

/** by its first bytes, never by a name or by what somebody says it is; undefined for what is no picture we take */
export const kindOfPicture = (bytes: Uint8Array): PictureKind | undefined => {
  const head = String.fromCodePoint(...bytes.subarray(0, 64));
  if (head.startsWith('\u{89}PNG\r\n\u{1A}\n')) return 'png';
  if (head.startsWith('\u{FF}\u{D8}\u{FF}')) return 'jpeg';
  if (/^GIF8[79]a/u.test(head)) return 'gif';
  if (/^RIFF[^]{4}WEBP/u.test(head)) return 'webp';

  // the brand it is, or one of those it says it can be read as
  return /^[^]{4}ftyp(?:[^]{4})*?avi[fs]/u.test(head) ? 'avif' : undefined;
};

/** by what the browser says of a file, from the end of its name; one with no such end may be a picture. Its bytes have the last word */
export const kindOfType = (type: string): PictureKind | undefined =>
  type === '' ? 'png' : KINDS.find((kind) => type === `image/${ kind }`);

type PictureKind = (typeof KINDS)[ number ];
