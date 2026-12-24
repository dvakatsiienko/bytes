import { Fragment } from 'react';

import type { Content } from '../../script/content-schema';
import { Badges } from './Badges';
import { Logo } from './Logo';
import { OutLink, Words } from './Words';

/** one place he worked at */
export const Job = (props: JobProps) => {
  const { job } = props;
  const companies = job.companies ?? [{ name: job.company, url: job.url }];
  const isMany = companies.length > 1;
  const isNow = job.dates.endsWith('present');
  const [ logo ] = job.logos ?? [];

  const companyListJSX = companies.map((company, at) => {
    const file = isMany && job.logos?.[ at ];

    return (
      <Fragment key = { company.name }>
        { at > 0 && ', ' }
        { file && <Logo file = { file } name = { company.name } /> }
        <b>
          { company.url ? (
            <OutLink href = { company.url }>{ company.name }</OutLink>
          ) : (
            company.name
          ) }
        </b>
      </Fragment>
    );
  });
  const bulletListJSX = job.bullets?.map((bullet) => {
    return (
      <li key = { bullet }>
        <Words text = { bullet } />
      </li>
    );
  });

  return (
    <article className = 'part-job'>
      <div className = 'part-job-head' data-many = { isMany || undefined }>
        { logo && !isMany && <Logo file = { logo } name = { job.company } /> }
        <h3 className = 'part-job-name' data-big = { job.bullets ? true : undefined }>
          { companyListJSX }
          { isMany ? (
            <br />
          ) : (
            <>
              { ' ' }
              <i>/</i>{ ' ' }
            </>
          ) }
          { job.title }
        </h3>
        <span className = 'part-date' data-now = { isNow || undefined }>
          { job.dates }
        </span>
      </div>
      { job.note && (
        <p className = 'part-note'>
          <Words text = { job.note } />
        </p>
      ) }
      { bulletListJSX && (
        <ul className = 'part-bullets mt-[calc(6*var(--pt))]'>{ bulletListJSX }</ul>
      ) }
      { job.stack && <Badges tools = { job.stack } /> }
    </article>
  );
};

interface JobProps {
  job: Content[ 'experience' ][ number ];
}
