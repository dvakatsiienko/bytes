// runs before the page's own script: every pick the open decision showed, in `window.picks`; and, once `window.lateBy` is set, every
// second reading of the design comes that many ms late, so the server's news arrives in the wrong order
window.picks = [];
const pickNow = () => {
  const rows = [
    ...document.querySelectorAll('[data-open] button[aria-pressed]'),
  ];
  if (rows.length === 0) return;
  const now = rows.findIndex((row) => row.ariaPressed === 'true');
  if (now !== window.picks.at(-1)) window.picks.push(now);
};
new MutationObserver(pickNow).observe(document, {
  attributes: true,
  childList:  true,
  subtree:    true,
});
const realFetch = window.fetch;
let reads = 0;
window.fetch = async (...given) => {
  const answer = await realFetch(...given);
  const lateBy = Number(localStorage.getItem('late-by') ?? 0);
  if (lateBy > 0 && /\/api\/designs\/[^/]+$/.test(String(given[ 0 ]))) {
    reads += 1;
    await new Promise((resolve) => {
      setTimeout(resolve, reads % 2 === 1 ? lateBy : lateBy / 4);
    });
  }

  return answer;
};
