// every question in the list shows all its words, inside the window: `whole`, or what is cut
(() => {
  const cut = [ ...document.querySelectorAll('aside li p.select-text') ].filter(
    (question) =>
      question.scrollHeight > question.clientHeight + 1 ||
      question.getBoundingClientRect().right > innerWidth,
  );

  return cut.length === 0
    ? 'whole'
    : `cut: ${ cut.map((question) => question.textContent.slice(0, 20)).join(' / ') }`;
})();
