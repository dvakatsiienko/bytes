import { content } from '@/content';

/** who he is: the same words on the same pixels on both pages */
export const Head = () => {
  return (
    <div>
      <h1 className = '-ml-[3px] text-[60px] leading-none font-extrabold tracking-[-.034em] whitespace-nowrap tight:text-[54px] narrow:text-[4.7cqi] column:-ml-[2px] column:text-[min(40px,10.3cqi)] tablet:text-[min(54px,8.6cqi)]'>
        { content.name }
      </h1>
      <p className = 'mt-[14px] text-[24px] leading-[1.2] font-semibold tight:mt-[10px] tight:text-[22px] column:mt-[10px] column:text-[20px] tablet:text-[23px]'>
        { content.role }
      </p>
      <p className = 'mt-[5px] text-[17px] leading-[1.4] text-quiet tight:mt-[3px] tight:text-[16px] column:text-[15px] column:tracking-[-.005em] tablet:text-[17px]'>
        { content.tagline }
      </p>
      <p className = 'mt-[20px] flex tight:mt-[15px]'>
        <span className = 'part-status'>{ content.status }</span>
      </p>
    </div>
  );
};
