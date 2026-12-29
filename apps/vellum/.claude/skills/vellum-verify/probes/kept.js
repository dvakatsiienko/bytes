// a marker set once on the page: `set` the first call, `kept` while the page never reloaded
(() => {
  if (window.__lensKept) return 'kept';
  window.__lensKept = true;

  return 'set';
})();
