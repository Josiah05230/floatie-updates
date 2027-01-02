// Whole places to race through. Looks only: the course and the physics are the same in all of them.
'use strict';

// A prop is a list of parts: shape, colour, place, size, turn; all for a prop of size 1 standing at 0.
const PROPS = {
  // playground
  swings: [
    ...[-1, 1].flatMap(s => [['rod', 0xd0262e, [s * .9, .6, .25], [.06, 1.35, .06], [-.38, 0, 0]], ['rod', 0xd0262e, [s * .9, .6, -.25], [.06, 1.35, .06], [.38, 0, 0]]]),
    ['rod', 0xd0262e, [0, 1.22, 0], [.07, 1.9, .07], [0, 0, Math.PI / 2]],
    ...[-.4, .4].flatMap(x => [['rod', 0x333740, [x, .82, 0], [.02, .8, .02]], ['box', 0x2f8fe0, [x, .42, 0], [.36, .07, .2]]]),
  ],
  seesaw: [['cone', 0x2f8fe0, [0, .22, 0], [.3, .45, .3]], ['box', 0xffd23f, [0, .5, 0], [2.1, .09, .3], [0, 0, .22]], ['ball', 0xd0262e, [-.85, .55, 0], .17], ['ball', 0x3fae5a, [.85, .92, 0], .17]],
  blocks: [['box', 0xd0262e, [-.4, .33, 0], .65], ['box', 0x2f8fe0, [.35, .33, .1], .65, [0, .35, 0]], ['box', 0xffd23f, [0, .98, .05], .62, [0, .7, 0]]],
  oak: [['rod', 0x8a5a34, [0, .5, 0], [.14, 1, .14]], ['ball', 0x3fae5a, [0, 1.3, 0], .6], ['ball', 0x58c26a, [.35, 1.05, .15], .36], ['ball', 0x58c26a, [-.35, 1.1, -.1], .4]],
  // roller coaster
  wheel: [
    ['loop', 0xf4f7fb, [0, 1.3, 0], 1.05], ['loop', 0xff5c8a, [0, 1.3, .12], .75],
    ...[0, 1, 2].map(k => ['rod', 0xf4f7fb, [0, 1.3, 0], [.03, 2.1, .03], [0, 0, k * Math.PI / 3]]),
    ...Array.from({ length: 6 }, (_, k) => ['box', [0xffd23f, 0x4cc38a, 0x4cc3e0][k % 3], [Math.sin(k * 1.047) * 1.05, 1.3 - Math.cos(k * 1.047) * 1.05, 0], [.28, .24, .28]]),
    ...[-1, 1].map(s => ['rod', 0x9aa0ab, [s * .35, .65, .1], [.07, 1.45, .07], [0, 0, s * .5]]),
  ],
  tent: [['rod', 0xf4f7fb, [0, .35, 0], [.75, .7, .75]], ['cone', 0xd0262e, [0, 1.05, 0], [.95, .75, .95]], ['rod', 0x333740, [0, 1.6, 0], [.03, .45, .03]], ['box', 0xffd23f, [.2, 1.75, 0], [.4, .2, .03]]],
  balloons: [...[[0, 1.6, 0, 0xd0262e], [.4, 1.3, .1, 0xffd23f], [-.4, 1.35, -.1, 0x2f8fe0]].flatMap(([x, y, z, c]) => [['ball', c, [x, y, z], [.34, .42, .34]], ['rod', 0xeeeeee, [x / 2, y / 2, z / 2], [.012, y, .012], [z * .6, 0, -x * .6]]])],
  // snow
  pine: [['rod', 0x8a5a34, [0, .25, 0], [.13, .5, .13]], ['cone', 0x2d7a55, [0, .8, 0], [.75, .8, .75]], ['cone', 0x2d7a55, [0, 1.25, 0], [.58, .7, .58]], ['cone', 0xf4f9ff, [0, 1.65, 0], [.36, .55, .36]]],
  snowman: [['ball', 0xf4f9ff, [0, .5, 0], .55], ['ball', 0xf4f9ff, [0, 1.2, 0], .38], ['ball', 0xf4f9ff, [0, 1.72, 0], .27], ['cone', 0xff7b1c, [0, 1.72, .36], [.07, .3, .07], [Math.PI / 2, 0, 0]],
    ...[-1, 1].map(s => ['ball', 0x14161c, [s * .1, 1.82, .23], .04]), ['rod', 0x222428, [0, 2.02, 0], [.2, .3, .2]], ['rod', 0x222428, [0, 1.9, 0], [.32, .04, .32]]],
  igloo: [['dome', 0xeaf4ff, [0, 0, 0], 1.1], ['dome', 0x2b3a55, [0, 0, 1], .38], ['loop', 0xbcd6ee, [0, 0, 1.08], .42]],
  // candy
  lolly: [['rod', 0xffffff, [0, .65, 0], [.08, 1.3, .08]], ['ball', 0xff4f9d, [0, 1.6, 0], [.65, .65, .22]], ['loop', 0xffffff, [0, 1.6, .2], .38], ['loop', 0xffffff, [0, 1.6, .22], .16]],
  gumdrop: [['dome', 0x9b6bff, [0, 0, 0], .75], ['dome', 0x4cc38a, [.85, 0, .3], .45], ['dome', 0xffd23f, [-.75, 0, .35], .38]],
  cane: [...Array.from({ length: 8 }, (_, k) => ['rod', k % 2 ? 0xffffff : 0xd0262e, [0, .1 + k * .2, 0], [.15, .2, .15]]), ...Array.from({ length: 5 }, (_, k) => ['ball', k % 2 ? 0xffffff : 0xd0262e, [.35 - Math.cos(k * .785) * .35, 1.6 + Math.sin(k * .785) * .35, 0], .16])],
  donut: [['loop', 0xd99a55, [0, .9, 0], .65], ['loop', 0xff7ab8, [0, .9, .14], .65], ['ball', 0xffffff, [0, 1.55, .28], .07], ['ball', 0xffd23f, [.5, 1.3, .28], .07], ['ball', 0x4cc3e0, [-.55, 1.15, .28], .07]],
  // disco
  mirrorball: [['rod', 0x333740, [0, .8, 0], [.05, 1.6, .05]], ['ball', 0xdfe6f2, [0, 1.9, 0], .5], ...Array.from({ length: 10 }, (_, k) => ['box', [0xff2d92, 0x00e5ff, 0xffe600][k % 3], [Math.sin(k * .63) * .48, 1.9 + Math.cos(k * 1.9) * .22, Math.cos(k * .63) * .48], .11])],
  speaker: [['box', 0x14161c, [0, .75, 0], [.9, 1.5, .6]], ['loop', 0xff2d92, [0, 1.05, .32], .22], ['loop', 0x00e5ff, [0, .45, .32], .3]],
  glow: [0xff2d92, 0xffe600, 0x39ff88, 0x00e5ff].map((c, k) => ['box', c, [(k - 1.5) * .32, .3 + [.3, .8, .5, 1][k] / 2, 0], [.22, .6 + [.3, .8, .5, 1][k], .22]]),
  // volcano
  volcano: [['cone', 0x3a2420, [0, .7, 0], [1.2, 1.4, 1.2]], ['rod', 0xff6a00, [0, 1.28, 0], [.34, .22, .34]], ['ball', 0xffd23f, [.1, 1.65, 0], .16], ['ball', 0xff6a00, [-.22, 1.9, .1], .12], ['ball', 0xff3b1c, [.25, 2.1, -.05], .09]],
  rocks: [['ball', 0x4a3330, [0, .3, 0], [.6, .45, .5]], ['ball', 0x2e1f1d, [.55, .2, .2], [.35, .3, .35]], ['cone', 0xff7b1c, [-.4, .55, 0], [.16, .6, .16]]],
  snag: [['rod', 0x241a18, [0, .65, 0], [.1, 1.3, .1]], ['rod', 0x241a18, [.25, 1.1, 0], [.05, .6, .05], [0, 0, -.9]], ['rod', 0x241a18, [-.22, .85, 0], [.05, .55, .05], [0, 0, .9]]],
  // giant kitchen
  mug: [['rod', 0xd0262e, [0, .6, 0], [.55, 1.2, .55]], ['loop', 0xd0262e, [.6, .65, 0], .3], ['rod', 0x5e3a1e, [0, 1.21, 0], [.47, .03, .47]], ['ball', 0xffffff, [.1, 1.55, 0], .14], ['ball', 0xffffff, [-.08, 1.85, 0], .1]],
  fork: [['rod', 0xcdd3dc, [0, .7, 0], [.09, 1.4, .09]], ['box', 0xcdd3dc, [0, 1.45, 0], [.55, .14, .09]], ...[-.22, 0, .22].map(x => ['rod', 0xcdd3dc, [x, 1.78, 0], [.05, .6, .05]])],
  egg: [['ball', 0xffffff, [0, .1, 0], [1, .14, .8]], ['dome', 0xffc21c, [.15, .18, 0], .36]],
  cake: [['rod', 0xffd9a0, [0, .3, 0], [.8, .6, .8]], ['rod', 0xff7ab8, [0, .68, 0], [.82, .18, .82]], ['rod', 0x4cc3e0, [0, 1, 0], [.06, .45, .06]], ['cone', 0xffb21c, [0, 1.35, 0], [.09, .24, .09]]],
  // bathroom
  rubber: [['ball', 0xffd42a, [0, .5, 0], [.7, .5, .55]], ['ball', 0xffd42a, [.4, 1.15, 0], .38], ['cone', 0xff8a1c, [.85, 1.1, 0], [.14, .35, .14], [0, 0, -Math.PI / 2]], ['ball', 0x14161c, [.6, 1.28, .3], .06]],
  bubbles: [['ball', 0xcdf2ff, [0, .5, 0], .42], ['ball', 0xe6f9ff, [.4, 1.1, .1], .28], ['ball', 0xcdf2ff, [-.15, 1.55, 0], .18], ['ball', 0xe6f9ff, [.1, 1.95, 0], .11]],
  brush: [['rod', 0x2f8fe0, [0, .8, 0], [.11, 1.6, .11]], ['box', 0x2f8fe0, [0, 1.75, 0], [.24, .6, .16]], ['box', 0xffffff, [0, 1.75, .17], [.2, .55, .2]]],
  roll: [['rod', 0xffffff, [0, .45, 0], [.55, .9, .55]], ['rod', 0xb98a55, [0, .91, 0], [.2, .03, .2]], ['box', 0xffffff, [.57, .3, 0], [.04, .65, .8]]],
  // space
  planet: [['ball', 0xff8a4c, [0, 1.5, 0], .7], ['loop', 0xffe1a6, [0, 1.5, 0], 1.05, [1.25, 0, .3]], ['ball', 0x9b6bff, [1.1, .5, 0], .22]],
  rocket: [['rod', 0xf4f7fb, [0, 1, 0], [.32, 1.3, .32]], ['cone', 0xd0262e, [0, 1.95, 0], [.33, .6, .33]], ['ball', 0x4cc3e0, [0, 1.2, .3], .14], ...[-1, 1].map(s => ['box', 0xd0262e, [s * .36, .5, 0], [.18, .55, .08], [0, 0, s * .35]]), ['cone', 0xffb21c, [0, .15, 0], [.2, .45, .2], [Math.PI, 0, 0]]],
  ufo: [['ball', 0x9aa0ab, [0, 1.4, 0], [.95, .22, .95]], ['dome', 0x7fe3e8, [0, 1.5, 0], .42], ...[0, 1, 2, 3].map(k => ['ball', 0xffe600, [Math.sin(k * 1.57 + .5) * .8, 1.34, Math.cos(k * 1.57 + .5) * .8], .08])],
  crater: [['loop', 0x8b8698, [0, .08, 0], .8, [Math.PI / 2, 0, 0]], ['ball', 0x6f6a7c, [.9, .2, .3], .26], ['ball', 0x8b8698, [-.8, .15, -.4], .18]],
  // dino jungle
  palm: [['rod', 0x8a5a34, [0, .8, 0], [.12, 1.6, .12], [0, 0, .1]], ...[0, 1, 2, 3, 4].map(k => ['ball', k % 2 ? 0x3fae5a : 0x2d8c4a, [-.08 + Math.cos(k * 1.257) * .45, 1.65, Math.sin(k * 1.257) * .45], [.5, .09, .2], [0, -k * 1.257, 0]])],
  dino: [['ball', 0x58b45a, [0, .8, 0], [.75, .55, .45]], ['rod', 0x58b45a, [.6, 1.4, 0], [.16, 1, .16], [0, 0, -.45]], ['ball', 0x58b45a, [.92, 1.9, 0], [.35, .22, .22]], ['ball', 0x14161c, [1.02, 1.98, .19], .05], ['cone', 0x58b45a, [-.95, .7, 0], [.25, .9, .25], [0, 0, 1.75]], ...[-.35, .35].map(x => ['rod', 0x3f8f45, [x, .25, 0], [.16, .5, .16]]), ...[-.3, 0, .3].map(x => ['cone', 0xffb21c, [x, 1.36, 0], [.12, .25, .06]])],
  fern: [...[-1, -.5, 0, .5, 1].map(s => ['cone', 0x3f9d4d, [s * .3, .45 - Math.abs(s) * .08, 0], [.16, .95, .08], [0, 0, -s * .7]])],
  nest: [['loop', 0xa97f4c, [0, .18, 0], .55, [Math.PI / 2, 0, 0]], ...[[-.2, .38, 0], [.22, .36, .1], [0, .36, -.22]].map(p => ['ball', 0xf4ecd8, p, [.2, .28, .2]])],
};

// A place is everything round you: the run, its paint and its sky. Water places borrow a slide paint and a sky by name.
const water = (id, name, wins, slide, sky) => ({ id, name, wins, slide, sky });
const WORLDS = [
  water('water', 'Water Park', 0, 'park', 'park'),
  water('lagoon', 'Lagoon', 0, 'lagoon', 'day'),
  water('cane', 'Candy Cane', 0, 'candy', 'cotton'),
  water('rainbow', 'Rainbow', 2, 'rainbow', 'day'),
  water('melon', 'Melon', 4, 'melon', 'sunset'),
  water('picnic', 'Picnic', 6, 'checker', 'day'),
  water('lava', 'Lava River', 9, 'lava', 'night'),
  water('gold', 'Solid Gold', 18, 'gold', 'space'),
  { id: 'play', name: 'Playground', wins: 0, floor: { pattern: 'stripes', colors: [0xd0262e, 0xff5a4f, 0xffd23f] }, ground: 0xe2c48a, hills: 0x6fae5c, pool: 0xe2c48a, props: ['swings', 'seesaw', 'blocks', 'oak'] },
  { id: 'coaster', name: 'Roller Coaster', wins: 0, floor: { pattern: 'planks', colors: [0xb07a45, 0x8a5a30, 0x5e3a1e] }, ground: 0x5fae52, hills: 0x47804a, pool: 0x2b2f3a, rails: true, props: ['wheel', 'tent', 'balloons', 'oak'] },
  { id: 'snow', name: 'Snow Run', wins: 2, floor: { pattern: 'ice', colors: [0xbfe6fa, 0x8fcbee, 0xffffff] }, ground: 0xeef5fc, hills: 0xd5e6f5, pool: 0xf4f9ff, props: ['pine', 'snowman', 'igloo', 'pine'] },
  { id: 'candy', name: 'Candy Land', wins: 5, floor: { pattern: 'swirl', colors: [0xff8fc0, 0xffffff, 0x8b4a2b] }, ground: 0x8b5a3c, hills: 0xff9db5, pool: 0xff7ab8, props: ['lolly', 'gumdrop', 'cane', 'donut'] },
  { id: 'disco', name: 'Disco Night', wins: 0, sky: { id: 'disco', top: 0x12002b, low: 0x7a1670, sea: 0x14062e, light: .8, stars: true }, floor: { pattern: 'rainbow', colors: [0xff2d92, 0x00e5ff, 0xffe600] }, ground: 0x1a1030, hills: 0x3b1670, pool: 0xff2d92, props: ['mirrorball', 'speaker', 'glow', 'glow'] },
  { id: 'volcano', name: 'Volcano', wins: 0, sky: { id: 'volcano', top: 0x2a0a0a, low: 0xff6a2a, sea: 0x3a0f08, light: .85 }, floor: { pattern: 'swirl', colors: [0x2a1512, 0xff6a00, 0x57201a] }, ground: 0x3b2622, hills: 0x552a22, pool: 0xff5a14, props: ['volcano', 'rocks', 'snag', 'rocks'] },
  { id: 'kitchen', name: 'Giant Kitchen', wins: 0, sky: { id: 'kitchen', top: 0xffe6b8, low: 0xfff6e2, sea: 0xd9b48a, light: 1 }, floor: { pattern: 'checker', colors: [0xd0262e, 0xffffff, 0x2b2f3a] }, ground: 0xc8955c, hills: 0xf1dcc0, pool: 0xfff3c4, props: ['mug', 'fork', 'egg', 'cake'] },
  { id: 'bath', name: 'Bath Time', wins: 1, sky: { id: 'bath', top: 0x8fd6e8, low: 0xe8fbff, sea: 0x9fe0ee, light: 1.05 }, floor: { pattern: 'checker', colors: [0x35b8c8, 0xffffff, 0x2b2f3a] }, ground: 0xbfe6ec, hills: 0xffffff, pool: 0xbdf0ff, props: ['rubber', 'bubbles', 'brush', 'roll'] },
  { id: 'jungle', name: 'Dino Jungle', wins: 2, sky: { id: 'jungle', top: 0x3f8f7a, low: 0xf4e3a1, sea: 0x2f7d63, light: .95 }, floor: { pattern: 'planks', colors: [0x6b8f3a, 0x4d6e2a, 0x33491c] }, ground: 0x3f7a34, hills: 0x2c5a30, pool: 0x3a8f6a, props: ['palm', 'dino', 'fern', 'nest'] },
  { id: 'space', name: 'Space Port', wins: 4, sky: { id: 'spaceport', top: 0x000004, low: 0x241050, sea: 0x0a0620, light: .85, stars: true }, floor: { pattern: 'dots', colors: [0x4a4f73, 0x9b6bff, 0x00e5ff] }, ground: 0x6b6680, hills: 0x453f63, pool: 0x7a3cff, props: ['planet', 'rocket', 'ufo', 'crater'] },
];
WORLDS.forEach(w => { w.key = 'world:' + w.id; });
const placeSlide = w => w.floor || SLIDES.find(s => s.id === w.slide) || SLIDES[0];
const placeSky = w => typeof w.sky === 'object' ? w.sky : SKIES.find(s => s.id === (w.sky || 'day')) || SKIES[0];
// Open by wins, bought, or (water places) bought back when paint and sky were sold on their own.
const placeOpen = (w, score) => w.wins <= score || owns(w.key) || (!!w.slide && (owns('slide:' + w.slide) || owns('sky:' + w.sky)));
