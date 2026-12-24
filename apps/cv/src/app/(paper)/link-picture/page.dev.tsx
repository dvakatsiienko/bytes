import { content } from '@/content';
import { TrackRecord } from '@/parts/TrackRecord';
import './link-picture.css';

/** the picture a messenger shows for the link: `paper:write` shoots it. a chat shows it small, so it says three things, large */
export default function LinkPicturePage() {
  const nameListJSX = content.apps.map((app) => {
    return (
      <button
        key = { app.name }
        aria-current = { app.name === 'TROPHY.SYS' }
        type = 'button'>
        { app.name }
      </button>
    );
  });

  return (
    <main className = 'link-picture'>
      <div className = 'link-picture-plate' />
      <div className = 'absolute top-[104px] left-[104px] w-[1160px]'>
        <h1 className = '-ml-[5px] text-[104px] leading-none font-extrabold tracking-[-.036em] whitespace-nowrap'>
          { content.name }
        </h1>
        <p className = 'mt-[20px] text-[42px] leading-[1.15] font-semibold tracking-[-.012em]'>
          { content.role }
        </p>
        <p className = 'mt-[10px] text-[29px] leading-[1.35] text-[#5f5d62]'>
          { content.tagline }
        </p>
        <div className = 'part-display'>
          <div className = 'part-glass' data-app = '1'>
            <TrackRecord app = { 1 } count = { content.apps.length } />
            <div className = 'part-ruler'>
              { nameListJSX }
              <i className = 'part-needle' />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
