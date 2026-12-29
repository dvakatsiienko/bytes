// in-screen.mjs ring|push|esc|link — what the kit asks of a screen: it has no origin, so the page can't look in and the browser does.
// ring: the ring's box against its pin's, both in window px: `scale=<zoom> delta=<worst edge gap>`
// push: a block that grows to 60 px in a second on top of that screen: `pushed <px the pin moved>`
// esc:  one Esc inside the live screen
// link: a click on the live screen's first link, and 1.5 s later whether each frame is still on its screen, never loaded anew
import { execFileSync } from 'node:child_process';

const browser = 'agent-browser';
const [ verb ] = process.argv.slice(2);
const ab = (...args) =>
  execFileSync(browser, args, { encoding: 'utf8' }).trim();
const js = (read, ...given) => {
  const said = JSON.parse(
    execFileSync(browser, [ 'eval', '--stdin' ], {
      encoding: 'utf8',
      input:    `(async () => JSON.stringify((await (${ read })(...${ JSON.stringify(given) })) ?? null))()`,
    }),
  );

  return typeof said === 'string' ? JSON.parse(said) : said;
};
const inScreen = (frame, read, ...given) => {
  ab('frame', frame);
  try {
    return js(read, ...given);
  } finally {
    ab('frame', 'main');
  }
};
const LIVE = '.lens-screen-live iframe';

/** the frame the ring lies over */
const ringed = () =>
  js(() => {
    const ring = document.querySelector('[data-ring]');
    if (!ring) return null;
    const frame = ring.parentElement.querySelector('iframe');
    const edges = ({ bottom, left, right, top }) => ({
      bottom,
      left,
      right,
      top,
    });

    return {
      screen: ring.closest('[data-screen]').getAttribute('data-screen'),
      frame:  edges(frame.getBoundingClientRect()),
      id:     ring.getAttribute('data-ring'),
      ring:   edges(ring.getBoundingClientRect()),
      scale:  frame.getBoundingClientRect().width / frame.offsetWidth,
    };
  });
const frameOf = (screen) => `[data-screen="${ screen }"] iframe`;

const says = {
  esc: () =>
    inScreen(LIVE, () => {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

      return 'sent';
    }),
  link: async () => {
    const clicked = inScreen(LIVE, () => {
      const link = document.querySelector('a[href]');
      if (!link) return 'no live screen link';
      globalThis.screenKept = true;
      link.click();

      return `clicked ${ link.getAttribute('href') }`;
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 1500);
    });
    const strays = js(() =>
      [ ...document.querySelectorAll('[data-screen] iframe') ].map((frame) =>
        frame.closest('[data-screen]').getAttribute('data-screen'),
      ),
    ).filter(
      (screen) =>
        !inScreen(
          frameOf(screen),
          (file) => decodeURIComponent(location.pathname).endsWith(file),
          `/${ screen }.dc.html`,
        ),
    );
    const isKept = inScreen(LIVE, () => globalThis.screenKept === true);

    return `${ clicked }, ${ strays.length === 0 ? 'every frame on its screen' : strays.join() }, ${ isKept ? 'kept' : 'reloaded' }`;
  },
  push: () => {
    const now = ringed();

    return now
      ? inScreen(
          frameOf(now.screen),
          async (id) => {
            const pin = document.querySelector(`#${ CSS.escape(id) }`);
            const { top } = pin.getBoundingClientRect();
            const block = document.createElement('div');
            block.style.cssText = 'height: 0; transition: height 1s';
            document.body.prepend(block);
            block.getBoundingClientRect();
            block.style.height = '60px';
            await new Promise((resolve) => {
              setTimeout(resolve, 1300);
            });

            return `pushed ${ Math.round(pin.getBoundingClientRect().top - top) }`;
          },
          now.id,
        )
      : 'no-ring';
  },
  ring: () => {
    const now = ringed();
    if (!now) return 'no-ring';
    const pin = inScreen(
      frameOf(now.screen),
      (id) => {
        const box = document
          .querySelector(`#${ CSS.escape(id) }`)
          ?.getBoundingClientRect();

        return box
          ? {
              bottom: box.bottom,
              left:   box.left,
              right:  box.right,
              top:    box.top,
            }
          : null;
      },
      now.id,
    );
    if (!pin) return 'no-pin';
    const { frame, ring, scale } = now;
    const delta = Math.max(
      Math.abs(ring.left - (frame.left + pin.left * scale)),
      Math.abs(ring.top - (frame.top + pin.top * scale)),
      Math.abs(ring.right - (frame.left + pin.right * scale)),
      Math.abs(ring.bottom - (frame.top + pin.bottom * scale)),
    );

    return `scale=${ scale.toFixed(3) } delta=${ delta.toFixed(2) }`;
  },
};
console.log(await says[ verb ]());
