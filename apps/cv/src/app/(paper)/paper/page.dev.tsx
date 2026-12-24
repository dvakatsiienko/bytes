import localFont from 'next/font/local';

import { MAIL_TO, shortUrl } from '@/lib/links';

import { FIRST_SHEET } from '../../../../script/paper-words';
import { content } from '@/content';
import { Badges } from '@/parts/Badges';
import { Facts } from '@/parts/Facts';
import { GlobeIcon, linkIcons, MailIcon } from '@/parts/icons';
import { Job } from '@/parts/Job';
import { School } from '@/parts/School';
import { OutLink, Words } from '@/parts/Words';
import './paper.css';

/** the cv as two sheets of A4: `paper:write` prints it, and hiring programs read it top to bottom, so nothing is positioned */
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
        <strong>{ skill.label }:</strong> { skill.text }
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
              <span>01</span>Me
            </h2>
            <p>{ content.summary }</p>
            <h2>
              <span>02</span>Experience
            </h2>
            { jobListJSX.slice(0, FIRST_SHEET) }
          </div>
          <div data-side = 'right'>
            <h2>
              <span>03</span>Facts
            </h2>
            <Facts />
            <h2>
              <span>04</span>Skills
            </h2>
            <div className = 'paper-skills'>{ skillListJSX }</div>
            <h2>
              <span>05</span>Strengths
            </h2>
            <ul className = 'part-bullets paper-strengths'>{ strengthListJSX }</ul>
          </div>
        </div>
        <p className = 'paper-number'>1 / 2</p>
      </div>
      <div className = 'paper-sheet'>
        <p className = 'paper-again'>
          <strong>{ content.name }</strong> <i>/</i> { content.role }
        </p>
        <div className = 'paper-columns'>
          <div data-side = 'main'>
            <h2>
              <span>02</span>Experience
            </h2>
            { jobListJSX.slice(FIRST_SHEET) }
          </div>
          <div data-side = 'right'>
            <h2>
              <span>06</span>Earlier
            </h2>
            { earlierListJSX }
            <h2>
              <span>07</span>Education
            </h2>
            { schoolListJSX }
          </div>
        </div>
        <p className = 'paper-number'>2 / 2</p>
      </div>
    </main>
  );
}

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
