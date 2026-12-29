/** his answer is in a call or read already, so the wake is for whatever else is unread: its button is there, or on, for that alone */
export const wakeForRest = () =>
  document.querySelector<HTMLElement>('[data-wake]')?.click();
