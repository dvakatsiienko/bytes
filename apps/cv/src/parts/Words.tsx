import { shortUrl } from '@/lib/links';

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

/** a link by its name; on paper nobody can press it, so there it is the address. css draws that one, or a program that reads the html would find the two words glued */
export const LinkName = (props: LinkNameProps) => {
  return (
    <>
      <span className = 'print:hidden'>{ props.name }</span>
      <span
        className = 'hidden before:content-[attr(data-short)] print:inline'
        data-short = { shortUrl(props.url) }
      />
    </>
  );
};

const MARK = /(\*\*.+?\*\*|\[.+?\]\(.+?\))/;

interface WordsProps {
  text: string;
}

interface LinkNameProps {
  name: string;
  url:  string;
}

interface OutLinkProps extends React.PropsWithChildren {
  href: string;
}
