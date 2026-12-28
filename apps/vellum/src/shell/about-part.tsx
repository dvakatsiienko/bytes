import { XIcon } from 'lucide-react';

import type { BlueprintPart } from '../../wire/index.ts';
import { blueprintPath, isPlaced } from '../../wire/index.ts';
import { hintOf } from '@/keys';
import { isPlain, leadOn } from '@/nav';
import { LinkedWords } from '@/words';

/** what the picked part is about, in the words an agent gave it; a part with none has no such card */
export const AboutPart = (props: AboutPartProps) => {
  const { name, part } = props;

  return (
    <section
      aria-label = 'about the picked part'
      className = 'flex max-h-full min-h-0 flex-col gap-1.5 overflow-y-auto px-5.5 pt-4 pb-5'>
      <div className = 'flex items-start gap-2'>
        <h2 className = 'min-w-0 flex-1 text-base font-semibold tracking-[-0.01em] wrap-anywhere'>
          { part.text.split('\n', 1)[ 0 ] ||
            ('screen' in part ? String(part.screen) : '') }
        </h2>
        <a
          aria-label = 'let go of this part'
          className = '-mt-1.5 -mr-2.5 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-card/60 hover:text-foreground max-md:-mt-2.5 max-md:-mr-4 max-md:size-11'
          href = { blueprintPath(name, part.in) }
          title = { `let go of this part (${ hintOf('back') })` }
          // one step out, as Esc goes: Back leads to where he came from
          onClick = { (event) => {
            if (!isPlain(event)) return;
            event.preventDefault();
            leadOn(blueprintPath(name, part.in));
            // the cross is gone with the card, and a key pressed next is for the drawing
            document
              .querySelector<HTMLElement>('[data-drawing]')
              ?.focus({ preventScroll: true });
          } }>
          <XIcon aria-hidden className = 'size-4' />
        </a>
      </div>
      <p className = 'text-sm/6 wrap-anywhere whitespace-pre-line'>
        <LinkedWords>{ part.description ?? '' }</LinkedWords>
      </p>
    </section>
  );
};

/** the picked part, if there is more to say of it */
export const aboutIn = (
  parts: Readonly<Record<string, BlueprintPart>> | undefined,
  id: string | undefined,
) => {
  const part = id === undefined ? undefined : parts?.[ id ];

  return isPlaced(part) && part.description ? part : undefined;
};

interface AboutPartProps {
  name: string;
  part: NonNullable<ReturnType<typeof aboutIn>>;
}
