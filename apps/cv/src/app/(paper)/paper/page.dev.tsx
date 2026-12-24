import localFont from 'next/font/local';

import { MAIL_TO, shortUrl } from '@/lib/links';

import { FIRST_SHEET } from '../../../../script/paper-words';
import { shapes } from './shapes';
import { content } from '@/content';
import { Badges } from '@/parts/Badges';
import { Facts } from '@/parts/Facts';
import { GlobeIcon, linkIcons, MailIcon } from '@/parts/icons';
import { Job } from '@/parts/Job';
import { School } from '@/parts/School';
import { OutLink, Words } from '@/parts/Words';
import './paper.css';

/** the cv as two sheets of A4: `paper:write` prints it, and hiring programs read it top to bottom. so all jobs follow each other under one readable «Experience», and what only a reader's eye needs (numbers, the title said again) is drawn */
export default function PaperPage() {
  const linkListJSX = [
    { label: 'Email', name: content.email, url: MAIL_TO },
    ...content.links.map((link) => {
      return { ...link, name: shortUrl(link.url) };
    }),
    { label: 'Site', name: shortUrl(content.site), url: content.site },
  ].map((link) => {
    const Icon = icons[ link.label ];

    return (
      <li key = { link.url } data-label = { link.label }>
        <OutLink href = { link.url }>{ link.name }</OutLink>
        { Icon && <Icon /> }
      </li>
    );
  });
  const jobListJSX = content.experience.map((job) => {
    return <Job key = { job.company } job = { job } />;
  });
  const earlierListJSX = content.earlier.map((job) => {
    return <Job key = { job.company } job = { job } />;
  });
  const skillListJSX = content.skills.map((skill) => {
    if ('tools' in skill)
      return <Badges key = { skill.tools[ 0 ] } tools = { skill.tools } />;

    return (
      <p key = { skill.label }>
        <b className = 'font-semibold'>{ skill.label }:</b> { skill.text }
      </p>
    );
  });
  const strengthListJSX = content.strengths.map((strength) => {
    return (
      <li key = { strength }>
        <Words text = { strength } />
      </li>
    );
  });
  const schoolListJSX = content.education.map((school) => {
    return <School key = { school.institution } school = { school } />;
  });

  return (
    <main className = { `paper ${ paperFigtree.className }` }>
      <div className = 'paper-sheet'>
        <header className = 'paper-head'>
          <div>
            <h1>{ content.name }</h1>
            <p className = 'paper-role'>{ content.role }</p>
            <p className = 'text-[#6a6a70]'>{ content.tagline }</p>
            <p className = 'paper-status'>{ content.status }</p>
          </div>
          <ul className = 'paper-links'>{ linkListJSX }</ul>
        </header>
        <div className = 'paper-columns'>
          <div data-side = 'main'>
            <h2>
              <Shape of = '01' />
              Me
            </h2>
            <p>{ content.summary }</p>
          </div>
          <div data-side = 'right'>
            <h2>
              <Shape of = '03' />
              Facts
            </h2>
            <Facts />
            <h2>
              <Shape of = '04' />
              Skills
            </h2>
            <div className = 'paper-skills'>{ skillListJSX }</div>
            <h2>
              <Shape of = '05' />
              Strengths
            </h2>
            <ul className = 'part-bullets paper-strengths'>{ strengthListJSX }</ul>
          </div>
          <div data-side = 'main'>
            <h2>
              <Shape of = '02' />
              Experience
            </h2>
            { jobListJSX.slice(0, FIRST_SHEET) }
          </div>
        </div>
        <p className = 'paper-number'>
          <Shape of = '1 / 2' />
        </p>
      </div>
      <div className = 'paper-sheet'>
        { /* read first: a program glues the last line of a sheet to the first of the next, and then the first job of this one to the job before it */ }
        <p className = 'paper-number'>2 / 2</p>
        <p className = 'paper-again'>
          <b>{ content.name }</b> <i>/</i> { content.role }
        </p>
        <div className = 'paper-columns'>
          <div data-side = 'main'>
            <h2>
              <Shape of = '02' />
              <Shape label = 'Experience' of = 'Experience' />
            </h2>
            { jobListJSX.slice(FIRST_SHEET) }
          </div>
          <div data-side = 'right'>
            <h2>
              <Shape of = '06' />
              Earlier
            </h2>
            { earlierListJSX }
            <h2>
              <Shape of = '07' />
              Education
            </h2>
            { schoolListJSX }
          </div>
        </div>
      </div>
    </main>
  );
}

const Shape = (props: ShapeProps) => {
  const { path, width } = shapes[ props.of ];

  return (
    <svg
      aria-hidden = { !props.label }
      aria-label = { props.label }
      className = 'paper-shape'
      role = { props.label ? 'img' : undefined }
      style = {{ width: `${ width / 1000 }em` }}
      viewBox = { `0 -700 ${ width } 700` }>
      <path d = { path } />
    </svg>
  );
};

const icons: typeof linkIcons = {
  ...linkIcons,
  Email: MailIcon,
  Site:  GlobeIcon,
};

/** a file per weight: from the variable font Chrome writes letters with no gaps between words, and a program reads «DimaVakatsiienko». its name is its own: next names a font after its constant, and the site has a `figtree` */
const paperFigtree = localFont({
  src: [
    { path: '../../../theme/fonts/figtree-400.woff2', weight: '400' },
    { path: '../../../theme/fonts/figtree-600.woff2', weight: '600' },
    { path: '../../../theme/fonts/figtree-700.woff2', weight: '700' },
  ],
});

interface ShapeProps {
  /** what a screen reader says; without it the shape is silent */
  label?: string;
  of:     keyof typeof shapes;
}
