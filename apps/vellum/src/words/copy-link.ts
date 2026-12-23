/** a link selected alone and copied is the whole address; among other words it stays as he sees it. A read aloud asks for no copy */
export const copyWholeLinks = () =>
  document.addEventListener('copy', (event) => {
    const selection = getSelection();
    const text = selection?.toString().trim();
    if (!text || event.target instanceof HTMLTextAreaElement) return;
    const [ link, ...more ] = [
      ...document.querySelectorAll<HTMLAnchorElement>('a[data-link]'),
    ].filter((one) => selection?.containsNode(one, true));
    if (!link || more.length > 0 || link.textContent !== text) return;
    event.preventDefault();
    event.clipboardData?.setData('text/plain', link.href);
  });
