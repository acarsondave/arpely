
/** Where the pegs sit: three a side (most acoustics, Gibson) or all six on one side (Fender). */
export type HeadstockLayout = '3+3' | 'inline';
type Layout = HeadstockLayout;

/* The headstocks the tuner and setup draw: still renders of two open-licence models (credited in docs/ASSETS.md), lit like
   the rest of the art. Every point below was measured on the 900px-tall webp in public/art, low E first.
   Pegs sit on the tuner keys, and the string in hand is drawn over the art from its post through the nut. */

export type Point = { x: number; y: number };
/** The way a key points off the headstock. Its string's letter sits beyond it on the panel, not on the wood. */
export type KeySide = 'left' | 'right' | 'top';
type Box = { x: number; y: number; w: number; h: number };
export type Mark = { cx: number; cy: number; len: number; angle: number; finish: 'pearl' | 'foil' };
export type Art = {
  /** File stem in public/art: `-light.webp` and `-dark.webp` follow the theme. */
  file: string;
  /** The image's size, and the part of it the board shows (the rest of the neck fades out). */
  w: number;
  h: number;
  view: Box;
  /** Which edge the neck leaves by, where the art fades into the panel. */
  fade: 'bottom' | 'left';
  posts: Point[];
  keys: Point[];
  /** Each string where it crosses the nut (found from the string highlights on the neck): the lit string runs post → here and on. */
  nut: Point[];
  /** Down the neck, as a direction: past the nut the strings run straight along it. */
  down: Point;
  /** From a key's centre to its knob's outer edge, along the key (alpha mask; the same on all six). */
  reach: number;
  /** The maker's mark: centre, length and angle in art pixels, and how it's applied (MakersMark). */
  mark: Mark;
};

const pts = (xy: number[][]): Point[] => xy.map(([x = 0, y = 0]) => ({ x, y }));

// "Acoustic Guitar - steel string" (Glowbox 3D, CC BY 4.0), logo painted out. E A D on the left, nut up.
const acousticPosts = pts([
  [94.7, 338],
  [110, 221.6],
  [117.2, 105.2],
  [232, 105.2],
  [240.1, 221.6],
  [252.9, 339.6],
]);
const acoustic = {
  file: 'headstock-acoustic',
  w: 350,
  h: 900,
  posts: acousticPosts,
  keys: pts([
    [26.5, 346],
    [38.5, 233.6],
    [49, 121.2],
    [302.7, 126.9],
    [310.7, 236],
    [322.7, 346],
  ]),
  nut: pts([[121.2, 546.7], [144.5, 546.7], [164.6, 546.7], [188.7, 546.7], [207.1, 546.7], [227.2, 546.7]]),
  down: { x: 0, y: 1 },
  reach: 20,
  // Inlaid in the crown, above the top pair of posts where no string crosses, as Martin and Taylor do.
  mark: { cx: 175, cy: 63, len: 90, angle: 0, finish: 'pearl' as const },
};

// "Ibanez RG270DX" (VoldePreuss, CC BY 4.0), refinished in a warm brown stain. Keys sit left of their posts;
// each is the centre of its key button (shaft excluded), measured on the alpha mask.
const electricPosts = pts([
  [100.9, 498.2],
  [132.7, 406.8],
  [160.5, 327.6],
  [190.3, 242.3],
  [218, 156],
  [245.8, 82],
]);
const electric = {
  file: 'headstock-electric',
  w: 373,
  h: 900,
  posts: electricPosts,
  keys: pts([[32.9, 497.2], [64.4, 412.6], [94.2, 333.3], [125.3, 248.5], [152.8, 173.3], [181.9, 95.4]]),
  nut: pts([[107.9, 690], [137, 690], [167.8, 690], [197.8, 690], [227.8, 690], [258.6, 690]]),
  down: { x: 0, y: 1 },
  reach: 25.5,
  // A decal up the open face between the treble string and the edge, reading from the nut towards the tip.
  mark: { cx: 296, cy: 262, len: 124, angle: -90, finish: 'foil' as const },
};

/* The phone's electric lies on its side (tip right, keys along the top): an upright column of six would push
   half of them under the tab bar. The side file is the upright one turned a quarter clockwise. */
const turn = (p: Point): Point => ({ x: electric.h - p.y, y: p.x });
const electricSide = {
  file: 'headstock-electric-side',
  w: electric.h,
  h: electric.w,
  posts: electric.posts.map(turn),
  keys: electric.keys.map(turn),
  nut: electric.nut.map(turn),
  down: { x: -1, y: 0 },
  reach: electric.reach,
  mark: { ...electric.mark, cx: electric.h - electric.mark.cy, cy: electric.mark.cx, angle: electric.mark.angle + 90 },
};

/** The side a key sticks out on, from its post. No headstock here has keys below their posts. */
export const keySide = (post: Point, key: Point): KeySide => (Math.abs(key.x - post.x) > Math.abs(key.y - post.y) ? (key.x < post.x ? 'left' : 'right') : 'top');

/** Every view shows the whole headstock, crown or tip included, fading out where the wood meets the neck: a cut crown reads as a broken picture.
    Desktop runs on past the nut; a phone stops at the acoustic's waist so the pills clear the tab bar, and its sideways electric's short fade ends before the low E post's ring. */
export function artFor(layout: Layout, desk: boolean): Art {
  if (layout === '3+3')
    return {
      ...acoustic,
      fade: 'bottom',
      view: desk ? { x: 0, y: 0, w: 350, h: 600 } : { x: 0, y: 0, w: 350, h: 460 },
    };
  if (desk)
    return {
      ...electric,
      fade: 'bottom',
      view: { x: 0, y: 0, w: 373, h: 720 },
    };
  return {
    ...electricSide,
    fade: 'left',
    view: { x: 340, y: 0, w: 560, h: 373 },
  };
}
