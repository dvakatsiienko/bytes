import { content } from '@/content';

export const PDF_PATH = '/dima-vakatsiienko-cv.pdf';
export const MAIL_TO = `mailto:${ content.email }`;

/** an address as a person reads it: «github.com/dvakatsiienko» */
export const shortUrl = (url: string) => url.replace(/^https:\/\/(www\.)?/, '');
