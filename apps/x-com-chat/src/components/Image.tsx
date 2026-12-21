'use client';

import { useState } from 'react';
import { cva, type VariantProps } from 'cva';
import { cn } from '@ui/kit/lib/utils';
import NextImage, { type ImageProps as NextImageProps } from 'next/image';

export const Image = (props: ImageProps) => {
  const {
    src,
    hasMask = false,
    intent = 'card',
    classNameImage: imageClassName,
    classNamePicture: pictureClassName,
    lassNameContainer: containerClassName,
    ...restProps
  } = props;

  const [ isLoaded, setIsLoaded ] = useState(false);

  const handleLoad = () => setIsLoaded(true);

  /* ? correct rounding for image, considering containr's rounding and padding */
  const imgRounding = 'rounded-[calc(var(--card-radius)-var(--card-padding))]';

  return (
    <section
      className = { containerCn({
        className: cn(
          // todo change direction different from layout direction
          'bg-background',
          'brand:bg-gradient-to-tr brand:from-gradient-layout-primary-1 brand:to-gradient-layout-primary-2',
          'outline outline-gray-900/10 -outline-offset-1 dark:outline-gray-100/10',
          containerClassName,
        ),
        intent,
      }) }>
      <picture className = { cn('relative grid', pictureClassName) }>
        <NextImage
          fill
          src = { src ?? imageFallback }
          className = { imageCn({
            className: cn('select-none', imageClassName, imgRounding),
            intent,
            mask:      isLoaded && hasMask,
          }) }
          onLoad = { handleLoad }
          { ...restProps }
        />

        { /* TODO test chadcn/skeleton */ }
        { !isLoaded && (
          <div
            className = { cn('absolute inset-0 bg-gradient-to-r', imgRounding) }
          />
        ) }
      </picture>
    </section>
  );
};

const containerCn = cva({
  base:     '[--card-padding:--spacing(3)] [--card-radius:var(--radius-4xl)]',
  variants: {
    intent: {
      /* ? correct rounding for container */
      card: 'rounded-(--card-radius) p-(--card-padding)',
    },
  },
});

const imageCn = cva({
  base:     'object-cover',
  variants: {
    intent: {
      card: 'outline outline-gray-900/10 -outline-offset-1 dark:outline-gray-100/10',
    },
    mask: {
      true: [ 'dark:mask-l-from-0% dark:mask-l-to-100%' ],
    },
  },
});

const imageFallback = '/image-fb.png';

interface ImageProps extends Omit<NextImageProps, 'src'>, ImageCnProps {
  classNameImage?:    string;
  classNamePicture?:  string;
  hasMask?:           boolean;
  lassNameContainer?: string;
  src:                string | null;
}

type ImageCnProps = Omit<VariantProps<typeof imageCn>, 'mask'>;
