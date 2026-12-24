/** a line of the content file: **strong** and [a link](https://…) are the only two marks it knows */
export const Words = (props: WordsProps) => {
  const pieceListJSX = props.text.split(MARK).map((piece, at) => {
    // oxlint-disable-next-line react/no-array-index-key -- the pieces of one line never move
    return <Piece key = { at } text = { piece } />;
  });

  return <>{ pieceListJSX }</>;
};

const Piece = (props: WordsProps) => {
  const [ , words, href ] = /^\[(.+)\]\((.+)\)$/.exec(props.text) ?? [];
  if (words && href) return <OutLink href = { href }>{ words }</OutLink>;
  if (props.text.startsWith('**'))
    // no `strong`: chrome tags one in a pdf with a name readers don't know, and they drop its words
    return <b className = 'font-semibold'>{ props.text.slice(2, -2) }</b>;

  return props.text;
};

/** the cv stays open while a reader looks at what it names */
export const OutLink = (props: OutLinkProps) => {
  return (
    <a href = { props.href } rel = 'noopener' target = '_blank'>
      { props.children }
    </a>
  );
};

const MARK = /(\*\*.+?\*\*|\[.+?\]\(.+?\))/;

interface WordsProps {
  text: string;
}

interface OutLinkProps extends React.PropsWithChildren {
  href: string;
}
