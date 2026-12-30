// the href of the «applied in vN» link in the open decision
(() => {
  const link = [ ...document.querySelectorAll('aside a') ].find((a) =>
    /^v\d/u.test(a.textContent),
  );

  return link ? link.getAttribute('href') : 'none';
})();
