/** a company's own picture, as big as the letters beside it */
export const Logo = (props: LogoProps) => {
  return (
    <span className = 'part-logo' data-look = { looks[ props.file ] }>
      <img
        alt = { `${ props.name } logo` }
        height = '28'
        loading = 'lazy'
        src = { `/logos/${ props.file }` }
        width = '28'
      />
    </span>
  );
};

/** `black` stands on black, `bare` has a shape of its own and no ground; their sizes stand in cv.css */
const looks: Record<string, 'bare' | 'black'> = {
  'buki-padded.jpg':    'bare',
  'corva-240.png':      'black',
  'dan-it-teal.png':    'bare',
  'qa-startup-500.png': 'bare',
  'turbo-stars.jpg':    'black',
  'ubisoft.svg':        'bare',
};

interface LogoProps {
  file: string;
  name: string;
}
