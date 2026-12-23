/** a held key repeats, and a focused button takes each repeat as a press */
export const ignoreRepeat = (event: {
  preventDefault: () => void;
  repeat:         boolean;
}) => {
  if (event.repeat) event.preventDefault();
};
