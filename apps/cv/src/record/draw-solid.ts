import {
  Color,
  DirectionalLight,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  NoToneMapping,
  OrthographicCamera,
  Scene,
  Vector2,
  WebGLRenderer,
} from 'three';

/**
 * the record as a solid: a pressed disc under two lamps, seen from straight above, so its tracks stand on the ruler's
 * steps. it is drawn only when something changed. the size, the tracks and the light's place all come from css
 */
export const drawSolid = (
  canvas: HTMLCanvasElement,
  onDrawn: (isDrawn: boolean) => void,
) => {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, canvas });
  renderer.toneMapping = NoToneMapping;
  // twice as fine on every screen: a groove is thinner than two plain pixels
  renderer.setPixelRatio(2);
  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 0, -1, 1, 400);
  camera.position.z = 200;
  const lamp = new DirectionalLight('#ffffff', 0.4);
  const second = new DirectionalLight('#f1f3ff', 0.1);
  scene.add(lamp, second);

  const uniforms = {
    open:  { value: 0 },
    rings: { value: [ 0, 0, 0, 0, 0 ] },
  };
  const vinyl = new MeshStandardMaterial({
    color:     new Color('#08080a'),
    // the still record's own black
    emissive:  new Color('#111113'),
    metalness: 0,
    roughness: 0.3,
  });
  vinyl.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAt;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAt = position.xy;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${ GROOVES }`)
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = groove(normal);',
      )
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight *= 1. + .9 * openness();\n#include <opaque_fragment>',
      );
  };
  const disc = new Mesh(new LatheGeometry(), vinyl);
  scene.add(disc);

  let shape = '';
  let isReady = false;
  const draw = () => {
    const { clientHeight: height, clientWidth: width } = canvas;
    if (width === 0 || height === 0 || renderer.getContext().isContextLost())
      return;
    const css = getComputedStyle(canvas);
    const size = (name: string) =>
      Number.parseFloat(css.getPropertyValue(name));
    const rings = [ 0, 1, 2, 3, 4 ].map((ring) => size(`--record-ring-${ ring }`));
    const middle = size('--record-middle');
    const next = [ width, height, middle, ...rings ].join();

    if (next !== shape) {
      shape = next;
      renderer.setSize(width, height, false);
      camera.right = width;
      camera.bottom = -height;
      camera.updateProjectionMatrix();
      disc.geometry.dispose();
      disc.geometry = press(rings);
      disc.position.x = middle;
      uniforms.rings.value = rings;
    }
    const turn = size('--record-light');
    stand(lamp, LAMP + turn, 44);
    stand(second, SECOND + turn / 2, 52);
    uniforms.open.value = size('--record-open');
    renderer.render(scene, camera);
    if (!isReady) {
      isReady = true;
      onDrawn(true);
    }
  };

  // css moves the light; while it does, every frame is drawn
  let frame = 0;
  const follow = () => {
    draw();
    const isMoving = (canvas.parentElement ?? canvas)
      .getAnimations()
      .some((move) => move.playState === 'running');
    frame = isMoving ? requestAnimationFrame(follow) : 0;
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(follow);
  };
  const watcher = new ResizeObserver(wake);
  watcher.observe(canvas);

  // the browser may take the graphics away and give them back
  const leaving = new AbortController();
  const { signal } = leaving;
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      isReady = false;
      onDrawn(false);
    },
    { signal },
  );
  canvas.addEventListener('webglcontextrestored', wake, { signal });

  return {
    stop: () => {
      leaving.abort();
      cancelAnimationFrame(frame);
      watcher.disconnect();
      disc.geometry.dispose();
      vinyl.dispose();
      renderer.dispose();
    },
    wake,
  };
};

/** a lamp far away, at an hour of the disc: 0 is up, 90 right, as css counts */
const stand = (light: DirectionalLight, turn: number, height: number) => {
  const [ around, up ] = [ (turn * Math.PI) / 180, (height * Math.PI) / 180 ];
  light.position.set(
    Math.sin(around) * Math.cos(up),
    Math.cos(around) * Math.cos(up),
    Math.sin(up),
  );
};

/** the disc's side view turned round its middle: a label sunk in, a bead round it, a flat field, a rounded edge */
const press = (rings: number[]) => {
  const [ label = 0 ] = rings;
  const edge = rings[ 4 ] ?? 0;
  const side = [
    [ 0.01, -1.6 ],
    [ label - 7, -1.6 ],
    [ label - 4, -0.4 ],
    [ label - 1, 0.7 ],
    [ label + 2, 0 ],
    [ edge - 5, 0 ],
    [ edge - 3, 1.1 ],
    [ edge - 1.2, 0.8 ],
    [ edge - 0.2, -1.2 ],
    [ edge, -4 ],
  ]
    .map(([ from = 0, height = 0 ]) => new Vector2(from, height))
    // from the edge in: so its faces look up
    .reverse();

  // a lathe turns round y; the disc faces the camera
  return new LatheGeometry(side, 220).rotateX(Math.PI / 2);
};

const LAMP = 222;
const SECOND = 262;

/** one groove is 3.4 px wide, its walls lean as the music did; between two tracks the vinyl is smooth */
const GROOVES = /* glsl */ `
varying vec2 vAt;
uniform float open;
uniform float rings[5];

float noise(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float music(float n) { float i = floor(n); return mix(noise(i), noise(i + 1.), smoothstep(0., 1., fract(n))); }

float inTracks(float r) {
  float on = step(rings[0] + 3., r) * step(r, rings[4] - 6.);
  for (int i = 1; i < 4; i++) on *= smoothstep(1.6, 3.2, abs(r - rings[i]));
  return on;
}
float openness() {
  float r = length(vAt), on = 0.;
  for (int i = 0; i < 4; i++) {
    float app = float(3 - i);
    on += clamp(1. - abs(app - open), 0., 1.) * step(rings[i] + 3., r) * step(r, rings[i + 1] - 3.);
  }
  return on;
}
vec3 groove(vec3 flatNormal) {
  float r = length(vAt);
  vec2 out2 = vAt / max(r, .001);
  float loud = .55 + .45 * music(r * .21) * music(r * .047 + 7.);
  float wall = sin(r * 1.848) * .62 * loud * inTracks(r);
  return normalize(flatNormal + vec3(out2 * wall, 0.));
}
`;
