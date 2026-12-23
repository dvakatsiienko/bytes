import { cx } from 'cva';
import type { Metadata } from 'next';
import Link from 'next/link';

import { ExternalLink } from '@/elements/ExternalLink';

import { content } from '@/content';
import { EMAIL_TO } from '@/frags';
import {
  ADDRESS_CV_FULL,
  ADDRESS_GITHUB_PERSONAL,
  ADDRESS_LINKEDIN_PERSONAL,
  ADDRESS_TELEGRAM_PERSONAL,
  LINK_ID_CV_TOOLS,
  LINK_X_COM_CHAT,
} from '@/links';

export default function CoverPage() {
  return (
    <main className = { cx('prose-custom prose-style mx-auto prose-hr:mb-6') }>
      <h3 className = 'mt-4'>Hi there, I'm Dima. I do Frontend.</h3>
      <hr />

      <p>
        I bring <b>{ yearsWith('React') } years</b> of <b>frontend development</b>{ ' ' }
        experience, with deep expertise in{ ' ' }
        <b>React ({ yearsWith('React') } years)</b>,{ ' ' }
        <b>Next.js ({ yearsWith('Next.js') } years)</b>,{ ' ' }
        <b>TypeScript ({ yearsWith('TypeScript') } years)</b> and{ ' ' }
        <b>Tailwind ({ yearsWith('Tailwind') } years)</b>.{ ' ' }
        <Link href = { `/#${ LINK_ID_CV_TOOLS }` }>See more tools I use</Link>. I’ve
        delivered many successful projects, focusing on high-quality
        functionality, clean UI/UX, and simplicity — challenges included.
      </p>

      <p>
        I’m looking for a cool new project, maybe a startup, where I can help
        build an awesome consumer-facing product. I’m excited to join a great
        team where I can put my skills and collaborative spirit to work on
        something impactful.
      </p>

      <p>
        👽 Check out my latest side project: an AI-driven{ ' ' }
        <ExternalLink href = { LINK_X_COM_CHAT }>X-COM Chat</ExternalLink>, where
        each character has its own personality. <br />
      </p>
      <blockquote>
        💡 You can find more of my work on&nbsp;
        <ExternalLink href = { ADDRESS_GITHUB_PERSONAL }>GitHub</ExternalLink>.
      </blockquote>

      <p>
        💬 Reach me out via <ExternalLink href = { EMAIL_TO }>Email</ExternalLink>,{ ' ' }
        <ExternalLink href = { ADDRESS_LINKEDIN_PERSONAL }>LinkedIn</ExternalLink>{ ' ' }
        or{ ' ' }
        <ExternalLink href = { ADDRESS_TELEGRAM_PERSONAL }>Telegram</ExternalLink>.
        <br />🔖 Check out my{ ' ' }
        <ExternalLink href = { ADDRESS_CV_FULL }>full CV</ExternalLink>.
      </p>
    </main>
  );
}

/** full years only: a year counts once it has passed */
const yearsWith = (name: string) => {
  const today = Temporal.Now.plainDateISO('Europe/Kyiv');
  const since = content.years.find((year) => year.name === name)?.since;

  if (!since) throw new Error(`the content file has no start date for ${ name }`);

  return Temporal.PlainDate.from(since).until(today, {
    largestUnit: 'years',
  }).years;
};

// the page is static: a daily refresh moves the years with no deploy
export const revalidate = 86_400;

// TODO turn into text and delete
// const keyAchievements = [
//     'Architected high-performance solutions with a focus on maintainability and robustness',
//     'Led platform redesigns, migrating legacy systems to modern tech stacks with up to 40% faster load times post-optimization',
//     'Built shared component libraries adopted across organizations, reducing development time by 20%',
//     'Mentored teammates, improving code quality and productivity',
// ];

export const metadata: Metadata = {
  description:
    'Dima Vakatsiienko Cover, Dima Vakatsiienko, Vakatsiienko Dmytro Viktorovytch',
  title: 'Dima Vakatsiienko Cover',
};
