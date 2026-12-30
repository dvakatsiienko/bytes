/** what the browser tab says: the design, and how many decisions are open */

export const tabTitle = (design: string, open: number) =>
  open > 0 ? `(${ open }) ${ design } · vellum` : `${ design } · vellum`;

export const setTab = (title: string, open: number) => {
  document.title = title;
  const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]');
  if (icon)
    icon.href = `data:image/svg+xml,${ encodeURIComponent(faviconSvg(open)) }`;
};

/** the lens mark; with open decisions a count badge sits on it, «9+» past nine */
export const faviconSvg = (open: number) => {
  const lens =
    '<circle cx="13" cy="13" r="8.5" fill="none" stroke="#9a3cc4" stroke-width="3.5"/><path d="M19.5 19.5 28 28" stroke="#9a3cc4" stroke-width="4" stroke-linecap="round"/>';
  // a dark disc with a white edge reads on a light and a dark tab bar alike
  const badge =
    open > 0
      ? `<circle cx="23" cy="9" r="9" fill="#1c1b19" stroke="#fff" stroke-width="1.5"/><text x="23" y="13" font-family="system-ui,sans-serif" font-size="${ open > 9 ? 9 : 12 }" font-weight="700" text-anchor="middle" fill="#fff">${ open > 9 ? '9+' : open }</text>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${ lens }${ badge }</svg>`;
};
