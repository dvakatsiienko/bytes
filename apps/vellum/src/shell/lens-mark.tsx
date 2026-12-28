/** vellum’s own mark: a lens and what it holds */
export const LensMark = (props: { className?: string }) => {
  return (
    <svg
      aria-hidden
      className = { props.className ?? 'size-5' }
      fill = 'none'
      viewBox = '0 0 20 20'>
      <circle cx = '8.5' cy = '8.5' r = '6.5' stroke = 'currentColor' strokeWidth = '2' />
      <path
        d = 'm13.4 13.4 4.1 4.1'
        stroke = 'currentColor'
        strokeLinecap = 'round'
        strokeWidth = '2.6'
      />
      <circle cx = '8.5' cy = '8.5' fill = 'currentColor' r = '2.6' />
    </svg>
  );
};
