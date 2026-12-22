// words another tab holds in ask-5's line: the store the tabs share, and the event it sends
(() => {
  const draft = {
    ask:      'ask-5',
    job:      'speak',
    key:      crypto.randomUUID(),
    question: 'what else?',
    text:     'half a thought',
  };
  localStorage.setItem(
    'unsaved-notes',
    JSON.stringify({ 'speak/ask-5/what else?': draft }),
  );

  return dispatchEvent(new Event('storage'));
})();
